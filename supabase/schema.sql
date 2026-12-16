-- Ejecutar UNA VEZ en SQL Editor de un proyecto nuevo.
begin;
create extension if not exists pgcrypto with schema extensions;
create table public.events (
 id uuid primary key default gen_random_uuid(), name text not null, slug text unique not null,
 event_date date, welcome_message text not null default 'Gracias por acompañarnos en este momento tan especial.',
 cover_image text, gallery_visibility text not null default 'private' check (gallery_visibility = 'private'),
 upload_enabled boolean not null default true, download_enabled boolean not null default false,
 accent_color text not null default '#152c55' check(accent_color ~ '^#[0-9a-fA-F]{6}$'),
 slideshow_seconds integer not null default 5 check(slideshow_seconds between 2 and 60),
 created_at timestamptz not null default now()
);
create table public.event_secrets(event_id uuid primary key references public.events on delete cascade, code_hash text not null);
create table public.guests (
 id uuid primary key default gen_random_uuid(), event_id uuid not null references public.events on delete cascade,
 user_id uuid not null references auth.users on delete cascade, display_name text not null default 'Invitado anónimo' check(char_length(display_name) between 1 and 80),
 photo_submissions integer not null default 0, message_submissions integer not null default 0,
 created_at timestamptz not null default now(), unique(event_id,user_id), unique(event_id,id)
);
create table public.administrators(user_id uuid not null references auth.users on delete cascade, event_id uuid not null references public.events on delete cascade, role text not null default 'admin' check(role in ('owner','admin')), created_at timestamptz default now(),primary key(user_id,event_id));
create table public.photos(
 id uuid primary key default gen_random_uuid(),event_id uuid not null references public.events on delete cascade,
 guest_id uuid not null, storage_path text not null unique, thumbnail_path text not null unique,
 display_name text not null default '', description text not null default '' check(char_length(description)<=500),
 file_size integer not null check(file_size between 1 and 6291456),status text not null default 'pending' check(status in ('pending','approved','rejected')),
 is_featured boolean not null default false, created_at timestamptz not null default now(), foreign key(event_id,guest_id) references public.guests(event_id,id)
);
create table public.messages(
 id uuid primary key default gen_random_uuid(),event_id uuid not null references public.events on delete cascade,guest_id uuid not null,
 display_name text not null default '',message text not null check(char_length(message) between 1 and 1000),
 emoji text not null default '♡' check(char_length(emoji)<=12),status text not null default 'pending' check(status in ('pending','approved','rejected')),
 created_at timestamptz not null default now(),foreign key(event_id,guest_id) references public.guests(event_id,id)
);
create table public.reactions(
 id uuid primary key default gen_random_uuid(),photo_id uuid not null references public.photos on delete cascade,
 guest_id uuid not null references public.guests on delete cascade,reaction_type text not null default 'heart' check(reaction_type='heart'),
 created_at timestamptz not null default now(),unique(photo_id,guest_id)
);
create table public.join_attempts(user_id uuid primary key references auth.users on delete cascade, window_start timestamptz not null, attempts int not null);
create index photos_event_status on public.photos(event_id,status,created_at desc);
create index messages_event_status on public.messages(event_id,status,created_at desc);
create index reactions_photo on public.reactions(photo_id);
create or replace function public.is_admin(e uuid) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.administrators where event_id=e and user_id=auth.uid()) $$;
create or replace function public.can_access(e uuid) returns boolean language sql stable security definer set search_path='' as $$ select public.is_admin(e) or exists(select 1 from public.guests where event_id=e and user_id=auth.uid()) $$;
create or replace function public.owns_guest(g uuid,e uuid) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.guests where id=g and event_id=e and user_id=auth.uid()) $$;
create or replace function public.join_event(p_slug text,p_code text default '',p_name text default 'Invitado anónimo') returns uuid
language plpgsql security definer set search_path='' as $$
declare ev public.events; gid uuid; n int;
begin
 if auth.uid() is null then return null; end if;
 select * into ev from public.events where slug=p_slug;
 if ev.id is null then return null; end if;
 select id into gid from public.guests where event_id=ev.id and user_id=auth.uid();
 if gid is not null then return gid; end if;
 insert into public.join_attempts values(auth.uid(),now(),1) on conflict(user_id) do update set attempts=case when public.join_attempts.window_start < now()-interval '15 minutes' then 1 else public.join_attempts.attempts+1 end,window_start=case when public.join_attempts.window_start < now()-interval '15 minutes' then now() else public.join_attempts.window_start end returning attempts into n;
 if n>10 then return null; end if;
 if ev.gallery_visibility='private' and not public.is_admin(ev.id) and not exists(select 1 from public.event_secrets where event_id=ev.id and code_hash=extensions.crypt(p_code,code_hash)) then return null; end if;
 insert into public.guests(event_id,user_id,display_name) values(ev.id,auth.uid(),coalesce(nullif(left(trim(p_name),80),''),'Invitado anónimo')) on conflict(event_id,user_id) do nothing;
 select id into gid from public.guests where event_id=ev.id and user_id=auth.uid(); return gid;
end $$;
create or replace function public.prepare_submission() returns trigger language plpgsql security definer set search_path='' as $$
declare g public.guests; cnt int; prefix text;
begin
 select * into g from public.guests where id=new.guest_id and event_id=new.event_id and user_id=auth.uid();
 if g.id is null then raise exception 'Invitado no autorizado'; end if;
 if not exists(select 1 from public.events where id=new.event_id and upload_enabled) then raise exception 'Evento cerrado'; end if;
 perform pg_advisory_xact_lock(hashtext(g.id::text));
 new.display_name=g.display_name; new.status='pending'; new.created_at=now();
 if tg_table_name='photos' then
  select photo_submissions into cnt from public.guests where id=g.id;
  if cnt>=50 then raise exception 'Límite de 50 fotografías por invitado'; end if;
  update public.guests set photo_submissions=photo_submissions+1 where id=g.id;
  new.is_featured=false;
  prefix=new.event_id::text||'/'||auth.uid()::text||'/'||new.id::text||'.jpg';
  if new.storage_path<>prefix or new.thumbnail_path<>prefix then raise exception 'Ruta inválida'; end if;
 else
  select message_submissions into cnt from public.guests where id=g.id;
  if cnt>=10 then raise exception 'Límite de 10 mensajes por invitado'; end if;
  update public.guests set message_submissions=message_submissions+1 where id=g.id;
 end if;
 return new;
end $$;
create trigger photo_prepare before insert on public.photos for each row execute function public.prepare_submission();
create trigger message_prepare before insert on public.messages for each row execute function public.prepare_submission();
create or replace function public.event_stats(e uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select case when public.can_access(e) then jsonb_build_object('photos',(select count(*) from public.photos where event_id=e and status='approved'),'guests',(select count(*) from public.guests where event_id=e),'messages',(select count(*) from public.messages where event_id=e and status='approved')) else null end
$$;
revoke all on function public.join_event(text,text,text),public.event_stats(uuid),public.is_admin(uuid),public.can_access(uuid),public.owns_guest(uuid,uuid),public.prepare_submission() from public,anon;
grant execute on function public.join_event(text,text,text),public.event_stats(uuid),public.is_admin(uuid),public.can_access(uuid),public.owns_guest(uuid,uuid) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('photos','photos',false,6291456,array['image/jpeg']),
 ('thumbnails','thumbnails',false,1048576,array['image/jpeg']),
 ('covers','covers',false,6291456,array['image/jpeg']) on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
insert into public.events(name,slug,welcome_message) values('NEXUS XXVI · Fiesta de promoción','nexus-xxvi','Celebremos el final de una etapa y el inicio de nuevos sueños. Comparte las fotografías y dedicatorias de la fiesta de promoción NEXUS XXVI del Colegio Santísima Virgen del Camino, Urb. Valdiviezo, SMP.');
-- Activar RLS antes del primer commit (las políticas se agregan en policies.sql).
alter table public.events enable row level security;
alter table public.event_secrets enable row level security;
alter table public.guests enable row level security;
alter table public.photos enable row level security;
alter table public.messages enable row level security;
alter table public.reactions enable row level security;
alter table public.administrators enable row level security;
alter table public.join_attempts enable row level security;
revoke all on public.events,public.guests,public.photos,public.messages,public.reactions,public.administrators,public.event_secrets,public.join_attempts from anon,authenticated;
-- Sin código configurado, el evento permanece cerrado a invitados.
commit;
