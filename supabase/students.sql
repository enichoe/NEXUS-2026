-- MIGRACIÓN ADITIVA. Ejecutar después de schema.sql y policies.sql.
-- Se conserva el álbum colectivo privado. Solo los perfiles individuales
-- contienen recuerdos públicos aprobados. No elimina información existente.
begin;

create table if not exists public.nexus_students (
 slug text primary key check (slug ~ '^[a-z0-9-]+$'),
 event_id uuid not null references public.events(id) on delete restrict,
 full_name text not null,
 roster_order integer not null,
 unique(event_id, roster_order)
);
insert into public.nexus_students(slug,event_id,full_name,roster_order)
select v.slug,e.id,v.full_name,v.roster_order from (values
 ('alfaro-mesahuanza-abigail', 'ALFARO MESAHUANZA, ABIGAIL', 1),
 ('ames-salas-viccenzo-yadiel', 'AMES SALAS VICCENZO YADIEL', 2),
 ('arevalo-lopez-nahomy', 'AREVALO LOPEZ NAHOMY', 3),
 ('arevalo-yauri-adriano', 'AREVALO YAURI ADRIANO', 4),
 ('barrientos-barzorda-aaron', 'BARRIENTOS BARZORDA AARON', 5),
 ('chavez-seminario-daniel', 'CHAVEZ SEMINARIO DANIEL', 6),
 ('diaz-herrera-greisy-zaid', 'DIAZ HERRERA GREISY ZAID', 7),
 ('donayre-torres-byron-andre', 'DONAYRE TORRES BYRON ANDRE', 8),
 ('fernandez-villalobos-yeisi', 'FERNANDEZ VILLALOBOS YEISI', 9),
 ('galindo-mejia-thaira', 'GALINDO MEJIA THAIRA', 10),
 ('garcia-mateo-daniel', 'GARCIA MATEO DANIEL', 11),
 ('llerena-izquierdo-dajhana', 'LLERENA IZQUIERDO DAJHANA', 12),
 ('lopez-gutierrez-hector-jose', 'LOPEZ GUTIERREZ HECTOR JOSE', 13),
 ('marti-ramirez-dalesca', 'MARTI RAMIREZ DALESCA', 14),
 ('micho-rodriguez-mathias', 'MICHO RODRIGUEZ MATHIAS', 15),
 ('patricio-saldana-randy', 'PATRICIO SALDAÑA RANDY', 16),
 ('sanes-matta-jairo', 'SANES MATTA JAIRO', 17),
 ('santiago-aguirre-andric', 'SANTIAGO AGUIRRE ANDRIC', 18),
 ('sebastian-pilco-amir-daniel', 'SEBASTIAN PILCO AMIR DANIEL', 19),
 ('tunke-capcha-maikell-alessandro', 'TUNKE CAPCHA MAIKELL ALESSANDRO', 20),
 ('ulffe-palma-ronald-fernando', 'ULFFE PALMA RONALD FERNANDO', 21),
 ('villalba-benavides-diego-daniel', 'VILLALBA BENAVIDES DIEGO DANIEL', 22)
) as v(slug,full_name,roster_order) cross join public.events e
where e.slug='nexus-xxvi'
on conflict(slug) do update set full_name=excluded.full_name,roster_order=excluded.roster_order;

do $$ begin
 if (select count(*) from public.nexus_students where event_id=(select id from public.events where slug='nexus-xxvi')) <> 22
 then raise exception 'No se pudo registrar la lista oficial NEXUS'; end if;
end $$;

create table if not exists public.nexus_student_photos (
 id uuid primary key default gen_random_uuid(),
 student_slug text not null references public.nexus_students(slug) on delete restrict,
 submitter_id uuid not null,
 author text not null check(char_length(btrim(author)) between 1 and 80),
 caption text not null default '' check(char_length(caption)<=300),
 storage_path text not null unique,
 file_size integer not null check(file_size between 1 and 6291456),
 ready boolean not null default false,
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 created_at timestamptz not null default now()
);
create table if not exists public.nexus_student_messages (
 id uuid primary key default gen_random_uuid(),
 student_slug text not null references public.nexus_students(slug) on delete restrict,
 submitter_id uuid not null,
 author text not null check(char_length(btrim(author)) between 1 and 80),
 message text not null check(char_length(btrim(message)) between 1 and 500),
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 created_at timestamptz not null default now()
);
create index if not exists nexus_photos_profile on public.nexus_student_photos(student_slug,status,created_at desc,id desc);
create index if not exists nexus_messages_profile on public.nexus_student_messages(student_slug,status,created_at desc,id desc);
create index if not exists nexus_photos_author on public.nexus_student_photos(submitter_id,created_at);
create index if not exists nexus_messages_author on public.nexus_student_messages(submitter_id,created_at);

alter table public.nexus_students enable row level security;
alter table public.nexus_student_photos enable row level security;
alter table public.nexus_student_messages enable row level security;
revoke all on public.nexus_students,public.nexus_student_photos,public.nexus_student_messages from public,anon,authenticated;
grant select on public.nexus_students to anon,authenticated;
-- No exponer los identificadores internos de los visitantes.
grant select(id,student_slug,author,caption,storage_path,file_size,ready,status,created_at) on public.nexus_student_photos to anon,authenticated;
grant select(id,student_slug,author,message,status,created_at) on public.nexus_student_messages to anon,authenticated;
grant update(status),delete on public.nexus_student_photos,public.nexus_student_messages to authenticated;
grant select,insert,update,delete on public.nexus_student_photos,public.nexus_student_messages to service_role;

create or replace function public.nexus_is_student_admin(s text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.nexus_students st join public.administrators a on a.event_id=st.event_id
 where st.slug=s and a.user_id=auth.uid())
$$;
revoke all on function public.nexus_is_student_admin(text) from public,anon;
grant execute on function public.nexus_is_student_admin(text) to authenticated;

drop policy if exists nexus_roster_read on public.nexus_students;
create policy nexus_roster_read on public.nexus_students for select to anon,authenticated using(true);
drop policy if exists nexus_public_photo_read on public.nexus_student_photos;
create policy nexus_public_photo_read on public.nexus_student_photos for select to anon,authenticated using(ready and status='approved');
drop policy if exists nexus_admin_photo_read on public.nexus_student_photos;
create policy nexus_admin_photo_read on public.nexus_student_photos for select to authenticated using(public.nexus_is_student_admin(student_slug));
drop policy if exists nexus_admin_photo_update on public.nexus_student_photos;
create policy nexus_admin_photo_update on public.nexus_student_photos for update to authenticated using(public.nexus_is_student_admin(student_slug)) with check(public.nexus_is_student_admin(student_slug));
drop policy if exists nexus_admin_photo_delete on public.nexus_student_photos;
create policy nexus_admin_photo_delete on public.nexus_student_photos for delete to authenticated using(public.nexus_is_student_admin(student_slug));
drop policy if exists nexus_public_message_read on public.nexus_student_messages;
create policy nexus_public_message_read on public.nexus_student_messages for select to anon,authenticated using(status='approved');
drop policy if exists nexus_admin_message_read on public.nexus_student_messages;
create policy nexus_admin_message_read on public.nexus_student_messages for select to authenticated using(public.nexus_is_student_admin(student_slug));
drop policy if exists nexus_admin_message_update on public.nexus_student_messages;
create policy nexus_admin_message_update on public.nexus_student_messages for update to authenticated using(public.nexus_is_student_admin(student_slug)) with check(public.nexus_is_student_admin(student_slug));
drop policy if exists nexus_admin_message_delete on public.nexus_student_messages;
create policy nexus_admin_message_delete on public.nexus_student_messages for delete to authenticated using(public.nexus_is_student_admin(student_slug));

-- Estado público, sin abrir la tabla privada events ni sus datos.
create or replace function public.nexus_student_uploads_open(s text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.nexus_students st join public.events e on e.id=st.event_id where st.slug=s and e.upload_enabled)
$$;
revoke all on function public.nexus_student_uploads_open(text) from public;
grant execute on function public.nexus_student_uploads_open(text) to anon,authenticated,service_role;

create or replace function public.nexus_submit_message(p_student text,p_author text,p_message text) returns uuid
language plpgsql security definer set search_path='' as $$
declare u uuid := auth.uid(); result uuid;
begin
 if u is null then raise exception 'Sesión de visitante requerida'; end if;
 if not public.nexus_student_uploads_open(p_student) then raise exception 'Perfil inexistente o aportes cerrados'; end if;
 if p_author is null or p_message is null or p_author !~ '[^[:space:]]' or p_message !~ '[^[:space:]]' or char_length(btrim(p_author)) not between 1 and 80 or char_length(btrim(p_message)) not between 1 and 500 then raise exception 'Nombre o mensaje inválido'; end if;
 perform pg_advisory_xact_lock(hashtextextended('nexus-msg-'||u::text,0));
 if (select count(*) from public.nexus_student_messages where submitter_id=u)>=30 or
 (select count(*) from public.nexus_student_messages where submitter_id=u and created_at>now()-interval '1 hour')>=10 then
 raise exception 'Límite de dedicatorias alcanzado'; end if;
 insert into public.nexus_student_messages(student_slug,submitter_id,author,message)
 values(p_student,u,btrim(p_author),btrim(p_message)) returning id into result;
 return result;
end $$;
revoke all on function public.nexus_submit_message(text,text,text) from public,anon;
grant execute on function public.nexus_submit_message(text,text,text) to authenticated;

-- Solo la Edge Function puede reservar una foto. El usuario se verifica allí
-- con Auth, y los archivos se validan antes de crear la reserva.
create or replace function public.nexus_reserve_photo(p_student text,p_user uuid,p_author text,p_caption text,p_size integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare photo_id uuid:=gen_random_uuid(); path text;
begin
 if p_user is null or not public.nexus_student_uploads_open(p_student) then raise exception 'Perfil inexistente o aportes cerrados'; end if;
 if p_author is null or p_author !~ '[^[:space:]]' or char_length(btrim(p_author)) not between 1 and 80 or p_caption is null or char_length(p_caption)>300 or p_size is null or p_size not between 1 and 6291456 then raise exception 'Datos de fotografía inválidos'; end if;
 perform pg_advisory_xact_lock(hashtextextended('nexus-photo-'||p_user::text,0));
 if (select count(*) from public.nexus_student_photos where submitter_id=p_user)>=50 or
 (select count(*) from public.nexus_student_photos where submitter_id=p_user and created_at>now()-interval '1 hour')>=20 then
 raise exception 'Límite de fotografías alcanzado'; end if;
 path:=p_student||'/'||photo_id::text||'.jpg';
 insert into public.nexus_student_photos(id,student_slug,submitter_id,author,caption,storage_path,file_size)
 values(photo_id,p_student,p_user,btrim(p_author),btrim(p_caption),path,p_size);
 return jsonb_build_object('id',photo_id,'path',path);
end $$;
revoke all on function public.nexus_reserve_photo(text,uuid,text,text,integer) from public,anon,authenticated;
grant execute on function public.nexus_reserve_photo(text,uuid,text,text,integer) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('nexus-student-photos','nexus-student-photos',false,6291456,array['image/jpeg']),
 ('nexus-student-thumbnails','nexus-student-thumbnails',false,1048576,array['image/jpeg'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

create or replace function public.nexus_read_photo_object(b text,n text) returns boolean
language sql stable security definer set search_path='' as $$
 select b in ('nexus-student-photos','nexus-student-thumbnails') and exists(
 select 1 from public.nexus_student_photos p
 where p.storage_path=n and ((p.ready and p.status='approved') or public.nexus_is_student_admin(p.student_slug)))
$$;
create or replace function public.nexus_delete_photo_object(b text,n text) returns boolean
language sql stable security definer set search_path='' as $$
 select b in ('nexus-student-photos','nexus-student-thumbnails') and exists(
 select 1 from public.nexus_student_photos p where p.storage_path=n and public.nexus_is_student_admin(p.student_slug))
$$;
revoke all on function public.nexus_read_photo_object(text,text),public.nexus_delete_photo_object(text,text) from public;
grant execute on function public.nexus_read_photo_object(text,text) to anon,authenticated;
grant execute on function public.nexus_delete_photo_object(text,text) to authenticated;
drop policy if exists nexus_read_student_storage on storage.objects;
create policy nexus_read_student_storage on storage.objects for select to anon,authenticated
 using(public.nexus_read_photo_object(bucket_id,name));
drop policy if exists nexus_delete_student_storage on storage.objects;
create policy nexus_delete_student_storage on storage.objects for delete to authenticated
 using(public.nexus_delete_photo_object(bucket_id,name));

create or replace function public.nexus_guard_photo() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
  if exists(select 1 from storage.objects where bucket_id in ('nexus-student-photos','nexus-student-thumbnails') and name=old.storage_path)
  then raise exception 'Elimine primero los archivos de Storage'; end if;
  return old;
 end if;
 if new.status='approved' and (not new.ready or not exists(select 1 from storage.objects where bucket_id='nexus-student-photos' and name=new.storage_path) or not exists(select 1 from storage.objects where bucket_id='nexus-student-thumbnails' and name=new.storage_path))
 then raise exception 'Faltan archivos de la fotografía'; end if;
 return new;
end $$;
revoke all on function public.nexus_guard_photo() from public,anon,authenticated;
drop trigger if exists nexus_guard_student_photo on public.nexus_student_photos;
create trigger nexus_guard_student_photo before update or delete on public.nexus_student_photos for each row execute function public.nexus_guard_photo();
commit;
