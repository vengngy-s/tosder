-- A cover someone chose for a trip: a free photo from Wikimedia Commons, or a picture they uploaded. Without one, the site picks a photo by the trip's name.
-- The site builds the photo's address from "file" itself, and must always show who made it.
create function app.is_photo(photo jsonb) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(photo) = 'object' and photo ?& '{file,place,by,licence,width}'::text[] and photo - '{file,place,by,licence,width}'::text[] = '{}'
    and photo ->> 'file' ~ '^[0-9a-f]{2}/[^/?#<>|]{1,200}$' and photo ->> 'place' ~ '\S' and char_length(photo ->> 'place') <= 200 and photo ->> 'by' ~ '\S' and char_length(photo ->> 'by') <= 200
    and photo ->> 'licence' ~ '^(CC0|Public domain|FAL|GFDL|KOGL Type 1|CC BY(-SA)? [0-9.]+( [A-Za-z]{2,4})?)$' and jsonb_typeof(photo -> 'width') = 'number' and (photo ->> 'width')::numeric between 250 and 100000, false) $$;
alter table public.trips add column cover_photo jsonb check (cover_photo is null or app.is_photo(cover_photo)),
  add column cover_file uuid unique references public.chat_files on delete set null, add constraint one_cover check (cover_photo is null or cover_file is null);
grant update (cover_photo, cover_file) on public.trips to authenticated;

-- As in 0015, and a cover must be a picture that this person uploaded to this trip.
create or replace function app.guard_trip() returns trigger language plpgsql set search_path = '' as $$ begin
  if current_user = 'authenticated' and (new.visibility, new.deleted_at, new.show_plan) is distinct from (old.visibility, old.deleted_at, old.show_plan) and old.owner_id is distinct from app.me() then
    raise exception 'Only the trip owner can do that.' using errcode = 'insufficient_privilege'; end if;
  if new.cover_file is distinct from old.cover_file and new.cover_file is not null and not (app.my_file(new.cover_file, new.id) and exists (select 1 from public.chat_files f where f.id = new.cover_file and f.kind = 'photo')) then
    raise exception 'That is not your picture.' using errcode = 'insufficient_privilege'; end if;
  if new.visibility = 'public' and old.visibility <> 'public' then new.published_at := now(); end if;
  return new; end $$;

-- As in 0015, with the cover.
create or replace function app.public_card(t public.trips) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'title', t.title, 'description', t.description, 'country_code', t.country_code, 'start_date', t.start_date, 'end_date', t.end_date, 'show_plan', t.show_plan,
    'cover_photo', t.cover_photo, 'cover_file', t.cover_file, 'traveller_id', t.owner_id, 'traveller', p.display_name, 'copies', (select count(*) from public.trip_copies c where c.trip_id = t.id),
    'destinations', case when t.show_plan then coalesce((select jsonb_agg(jsonb_build_object('name', d.name, 'country_code', d.country_code, 'description', d.description) order by d.position) from public.destinations d where d.trip_id = t.id and d.deleted_at is null), '[]') else '[]' end)
  from public.user_profiles p where p.user_id = t.owner_id $$;

-- As in 0012, and covers: people in the trip may open its cover, and anyone may while the trip is public.
-- Visitors without an account have a small part of the monthly limit, so they can't use up what chats need.
alter table app.traffic add column visitors bigint not null default 0;
create or replace function public.open_files(files uuid[], small boolean) returns setof uuid language plpgsql security definer set search_path = '' as $$
declare found uuid[]; bytes bigint;
begin
  if cardinality(files) > 50 then raise exception 'too many files' using errcode = 'check_violation'; end if;
  select array_agg(f.id), sum(case when small then coalesce(f.small_size, f.size) else f.size end) into found, bytes from public.chat_files f
    where f.id = any (files) and ((app.can(f.trip_id, 'view') and exists (select 1 from public.messages m where m.file_id = f.id and m.deleted_at is null))
      or exists (select 1 from public.trips t where t.cover_file = f.id and (app.can(t.id, 'view') or app.is_public(t))));
  if found is null then return; end if;
  if (select coalesce(sum(t.bytes), 0) from app.traffic t where t.day > current_date - 31) + bytes > 4000000000 then
    perform app.say('Photos and voice messages are paused, because Tosder reached its monthly limit. Text still works.'); end if;
  if app.me() is null and (select coalesce(sum(t.visitors), 0) from app.traffic t where t.day > current_date - 31) + bytes > 1000000000 then return; end if;
  insert into app.traffic as t (day, bytes, visitors) values (current_date, bytes, case when app.me() is null then bytes else 0 end)
    on conflict (day) do update set bytes = t.bytes + excluded.bytes, visitors = t.visitors + excluded.visitors;
  return query select unnest(found);
end $$;
grant execute on function public.open_files(uuid[], boolean) to anonymous;
create or replace function app.is_unused(file uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.messages m where m.file_id = file and m.deleted_at is null) and not exists (select 1 from public.trips t where t.cover_file = file)
    and exists (select 1 from public.chat_files f where f.id = file and (f.created_at < now() - interval '1 day' or exists (select 1 from public.messages m where m.file_id = f.id))) $$;

revoke execute on function app.is_photo(jsonb) from public;
grant execute on function app.is_photo(jsonb) to authenticated;
