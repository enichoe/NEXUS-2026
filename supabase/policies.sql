begin;
alter table public.events enable row level security;
alter table public.event_secrets enable row level security;
alter table public.guests enable row level security;
alter table public.photos enable row level security;
alter table public.messages enable row level security;
alter table public.reactions enable row level security;
alter table public.administrators enable row level security;
alter table public.join_attempts enable row level security;
revoke all on public.events,public.guests,public.photos,public.messages,public.reactions,public.administrators,public.event_secrets,public.join_attempts from anon,authenticated;
grant select on public.events,public.guests,public.photos,public.messages,public.reactions,public.administrators to authenticated;
grant update(name,welcome_message,event_date,cover_image,upload_enabled,download_enabled,accent_color,slideshow_seconds) on public.events to authenticated;
grant update(display_name) on public.guests to authenticated;
grant insert,delete on public.photos,public.reactions,public.messages to authenticated;
grant update(status,is_featured) on public.photos to authenticated;
grant update(status) on public.messages to authenticated;
create policy event_read on public.events for select to authenticated using(public.can_access(id));
create policy event_update on public.events for update to authenticated using(public.is_admin(id)) with check(public.is_admin(id));
create policy guest_read on public.guests for select to authenticated using(user_id=auth.uid() or public.is_admin(event_id));
create policy guest_name on public.guests for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy admin_read on public.administrators for select to authenticated using(user_id=auth.uid());
create policy photo_read on public.photos for select to authenticated using(public.is_admin(event_id) or (status='approved' and public.can_access(event_id)) or public.owns_guest(guest_id,event_id));
create policy photo_insert on public.photos for insert to authenticated with check(public.owns_guest(guest_id,event_id) and status='pending');
create policy photo_moderate on public.photos for update to authenticated using(public.is_admin(event_id)) with check(public.is_admin(event_id));
create policy photo_delete on public.photos for delete to authenticated using(public.is_admin(event_id) or (status='pending' and public.owns_guest(guest_id,event_id)));
create policy message_read on public.messages for select to authenticated using(public.is_admin(event_id) or (status='approved' and public.can_access(event_id)) or public.owns_guest(guest_id,event_id));
create policy message_insert on public.messages for insert to authenticated with check(public.owns_guest(guest_id,event_id) and status='pending');
create policy message_moderate on public.messages for update to authenticated using(public.is_admin(event_id)) with check(public.is_admin(event_id));
create policy message_delete on public.messages for delete to authenticated using(public.is_admin(event_id));
create policy reaction_read on public.reactions for select to authenticated using(exists(select 1 from public.photos p where p.id=photo_id and (public.is_admin(p.event_id) or (p.status='approved' and public.can_access(p.event_id)))));
create policy reaction_insert on public.reactions for insert to authenticated with check(exists(select 1 from public.photos p join public.events e on e.id=p.event_id where p.id=photo_id and p.status='approved' and public.owns_guest(guest_id,p.event_id)));
create policy reaction_delete on public.reactions for delete to authenticated using(exists(select 1 from public.photos p where p.id=photo_id and public.owns_guest(guest_id,p.event_id)));
-- Los objetos se autorizan usando las filas reales, no rutas dadas por el invitado.
create or replace function public.can_read_object(b text,n text) returns boolean language sql stable security definer set search_path='' as $$
select case when b='covers' then exists(select 1 from public.events e where e.cover_image=n and public.can_access(e.id))
when b in ('photos','thumbnails') then exists(select 1 from public.photos p where (case when b='photos' then p.storage_path else p.thumbnail_path end)=n and (public.is_admin(p.event_id) or (p.status='approved' and public.can_access(p.event_id)) or (p.status='pending' and public.owns_guest(p.guest_id,p.event_id)))) else false end $$;
create or replace function public.can_write_object(b text,n text) returns boolean language sql stable security definer set search_path='' as $$
select case when b='covers' then exists(select 1 from public.events e where split_part(n,'/',1)=e.id::text and public.is_admin(e.id))
when b in ('photos','thumbnails') then exists(select 1 from public.photos p where (case when b='photos' then p.storage_path else p.thumbnail_path end)=n and p.status='pending' and public.owns_guest(p.guest_id,p.event_id) and exists(select 1 from public.events e where e.id=p.event_id and e.upload_enabled)) else false end $$;
create or replace function public.can_delete_object(b text,n text) returns boolean language sql stable security definer set search_path='' as $$
select case when b='covers' then exists(select 1 from public.events e where split_part(n,'/',1)=e.id::text and public.is_admin(e.id))
when b in ('photos','thumbnails') then exists(select 1 from public.photos p where (case when b='photos' then p.storage_path else p.thumbnail_path end)=n and (public.is_admin(p.event_id) or (p.status='pending' and public.owns_guest(p.guest_id,p.event_id)))) else false end $$;
revoke all on function public.can_read_object(text,text),public.can_write_object(text,text),public.can_delete_object(text,text) from public,anon;
grant execute on function public.can_read_object(text,text),public.can_write_object(text,text),public.can_delete_object(text,text) to authenticated;
create policy album_read on storage.objects for select to authenticated using(public.can_read_object(bucket_id,name) or public.can_delete_object(bucket_id,name));
create policy album_insert on storage.objects for insert to authenticated with check(bucket_id='covers' and public.can_write_object(bucket_id,name));
create policy album_delete on storage.objects for delete to authenticated using(public.can_delete_object(bucket_id,name));
alter publication supabase_realtime add table public.photos, public.messages, public.reactions, public.events;
create or replace function public.guard_photo_changes() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
  if exists(select 1 from storage.objects where (bucket_id='photos' and name=old.storage_path) or (bucket_id='thumbnails' and name=old.thumbnail_path)) then raise exception 'Elimine primero los archivos de Storage'; end if;
  return old;
 end if;
 if new.status='approved' and (not exists(select 1 from storage.objects where bucket_id='photos' and name=new.storage_path) or not exists(select 1 from storage.objects where bucket_id='thumbnails' and name=new.thumbnail_path)) then raise exception 'Faltan archivos de la fotografía'; end if;
 return new;
end $$;
revoke all on function public.guard_photo_changes() from public,anon,authenticated;
create trigger photo_guard before update or delete on public.photos for each row execute function public.guard_photo_changes();
commit;
