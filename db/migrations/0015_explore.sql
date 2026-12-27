-- Public trips. Making a trip public shows its title, description, country, dates and the owner's name. Its places and daily plan
-- are a separate choice, so trips published before this choice existed keep showing only what their owners agreed to.
alter table public.trips add column show_plan boolean not null default false;
grant insert (show_plan), update (show_plan) on public.trips to authenticated;
create or replace function app.guard_trip() returns trigger language plpgsql set search_path = '' as $$ begin
  if current_user = 'authenticated' and (new.visibility, new.deleted_at, new.show_plan) is distinct from (old.visibility, old.deleted_at, old.show_plan) and old.owner_id is distinct from app.me() then
    raise exception 'Only the trip owner can do that.' using errcode = 'insufficient_privilege'; end if;
  if new.visibility = 'public' and old.visibility <> 'public' then new.published_at := now(); end if;
  return new; end $$;

create table public.trip_copies (trip_id uuid not null references public.trips on delete cascade, user_id uuid not null references public.users on delete cascade, copied_at timestamptz not null default now(), primary key (trip_id, user_id));
create table public.trip_reports (trip_id uuid not null references public.trips on delete cascade, user_id uuid not null references public.users on delete cascade,
  reason text not null check (reason in ('offensive', 'private', 'spam', 'other')), note text check (char_length(note) <= 1000), reported_at timestamptz not null default now(), primary key (trip_id, user_id));
alter table public.trip_copies enable row level security;
alter table public.trip_reports enable row level security;
revoke all on public.trip_copies, public.trip_reports from anonymous, authenticated;

-- Everything a stranger may see about a trip in a list. Never who else was in it, and nothing about money, bookings or chat.
create function app.public_card(t public.trips) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'title', t.title, 'description', t.description, 'country_code', t.country_code, 'start_date', t.start_date, 'end_date', t.end_date, 'show_plan', t.show_plan,
    'traveller_id', t.owner_id, 'traveller', p.display_name, 'copies', (select count(*) from public.trip_copies c where c.trip_id = t.id),
    'destinations', case when t.show_plan then coalesce((select jsonb_agg(jsonb_build_object('name', d.name, 'country_code', d.country_code, 'description', d.description) order by d.position) from public.destinations d where d.trip_id = t.id and d.deleted_at is null), '[]') else '[]' end)
  from public.user_profiles p where p.user_id = t.owner_id $$;
create function app.is_public(t public.trips) returns boolean language sql immutable set search_path = '' as $$ select t.visibility = 'public' and t.deleted_at is null $$;

-- Search by words in the title, description, traveller's name or places. "popular" puts the most copied first.
create function public.explore_trips(words text default null, country text default null, popular boolean default false, skip int default 0) returns setof jsonb language sql stable security definer set search_path = '' as $$
  select app.public_card(t) from public.trips t join public.user_profiles p on p.user_id = t.owner_id
  where app.is_public(t)
    and (country is null or t.country_code = country or (t.show_plan and exists (select 1 from public.destinations d where d.trip_id = t.id and d.deleted_at is null and d.country_code = country)))
    and (words is null or position(lower(words) in lower(concat_ws(' ', t.title, t.description, p.display_name))) > 0
      or (t.show_plan and exists (select 1 from public.destinations d where d.trip_id = t.id and d.deleted_at is null and position(lower(words) in lower(d.name)) > 0)))
  order by case when popular then (select count(*) from public.trip_copies c where c.trip_id = t.id) end desc nulls last, t.published_at desc, t.id limit 24 offset greatest(0, least(skip, 5000)) $$;
-- The countries people can filter by, with the most trips first.
create function public.explore_countries() returns table (country_code text, trips int) language sql stable security definer set search_path = '' as $$
  select x.code, count(distinct x.id)::int from (
    select t.id, t.country_code::text as code from public.trips t where app.is_public(t)
    union select t.id, d.country_code from public.trips t join public.destinations d on d.trip_id = t.id and d.deleted_at is null where app.is_public(t) and t.show_plan) x
  where x.code is not null group by x.code order by 2 desc, 1 limit 60 $$;

-- One public trip with its plan, if the owner shows it. Notes, costs, booking details, phone numbers and the address of where people slept stay out.
create function public.open_public_trip(trip uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select app.public_card(t) || jsonb_build_object('items', case when t.show_plan then coalesce((
    select jsonb_agg(jsonb_build_object('id', i.id, 'day', y.day - coalesce(t.start_date, (select min(z.day) from public.itineraries z join public.itinerary_items j on j.itinerary_id = z.id and j.deleted_at is null where z.trip_id = t.id and z.deleted_at is null)) + 1,
        'title', i.title, 'category', i.category, 'start_time', i.start_time, 'end_time', i.end_time, 'place', d.name,
        'description', case when i.category <> 'accommodation' then i.description end, 'location', case when i.category <> 'accommodation' then i.location end,
        'mode', w.mode, 'from_place', w.from_place, 'to_place', w.to_place) order by y.day, i.position, i.created_at)
      from public.itinerary_items i join public.itineraries y on y.id = i.itinerary_id and y.deleted_at is null
      left join public.destinations d on d.id = i.destination_id and d.deleted_at is null left join public.transportation w on w.item_id = i.id and i.category = 'transportation'
      where i.trip_id = t.id and i.deleted_at is null), '[]') else '[]' end)
  from public.trips t where t.id = trip and app.is_public(t) $$;

-- A traveller's page exists only while they have a public trip.
create function public.open_traveller(person uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', p.display_name, 'bio', p.bio, 'trips', x.trips) from public.user_profiles p,
    lateral (select jsonb_agg(app.public_card(t) order by t.published_at desc) as trips from public.trips t where t.owner_id = person and app.is_public(t)) x
  where p.user_id = person and x.trips is not null $$;

-- Makes a private trip of one's own from a public one, starting on another day. It takes only what a stranger may see.
create function public.copy_trip(source uuid, copy uuid, starts date) returns void language plpgsql security definer set search_path = '' as $$
declare t public.trips; part record; ids jsonb := '{}'; day_id uuid; item uuid; first date;
begin
  if app.me() is null then raise exception 'Please sign in first.' using errcode = 'insufficient_privilege'; end if;
  if exists (select 1 from public.trips x where x.id = copy and x.owner_id = app.me()) then return; end if;
  select * into t from public.trips x where x.id = source;
  if t.id is null or not app.is_public(t) then perform app.say('This trip isn''t public any more.'); end if;
  if starts is null or starts < date '2000-01-01' or starts > date '2100-01-01' then perform app.say('Choose the day you leave.'); end if;
  first := coalesce(t.start_date, (select min(y.day) from public.itineraries y where y.trip_id = t.id and y.deleted_at is null), starts);
  insert into public.trips (id, owner_id, title, description, country_code, start_date, end_date, currency)
    select copy, app.me(), t.title, 'Based on "' || t.title || '" by ' || p.display_name || '.', t.country_code, starts,
      starts + case when t.show_plan or t.end_date is not null then greatest(coalesce(t.end_date, t.start_date) - first, 0) else 0 end, coalesce(s.currency, 'USD')
    from public.user_profiles p left join public.user_preferences s on s.user_id = app.me() where p.user_id = t.owner_id;
  if t.show_plan then
    for part in select * from public.destinations d where d.trip_id = source and d.deleted_at is null order by d.position limit 200 loop
      ids := ids || jsonb_build_object(part.id, gen_random_uuid());
      insert into public.destinations (id, trip_id, name, description, country_code, position) values ((ids ->> part.id::text)::uuid, copy, part.name, part.description, part.country_code, part.position);
    end loop;
    for part in select i.*, y.day, w.mode, w.from_place, w.to_place from public.itinerary_items i join public.itineraries y on y.id = i.itinerary_id and y.deleted_at is null
        left join public.transportation w on w.item_id = i.id and i.category = 'transportation' where i.trip_id = source and i.deleted_at is null order by y.day, i.position limit 1000 loop
      insert into public.itineraries (trip_id, day) values (copy, starts + (part.day - first)) on conflict (trip_id, day) where deleted_at is null do nothing;
      select y.id into day_id from public.itineraries y where y.trip_id = copy and y.day = starts + (part.day - first) and y.deleted_at is null;
      item := gen_random_uuid();
      insert into public.itinerary_items (id, trip_id, itinerary_id, destination_id, category, title, description, location, start_time, end_time, position)
        values (item, copy, day_id, (ids ->> part.destination_id::text)::uuid, part.category, part.title, case when part.category <> 'accommodation' then part.description end, case when part.category <> 'accommodation' then part.location end, part.start_time, part.end_time, part.position);
      if part.category = 'transportation' then insert into public.transportation (item_id, mode, from_place, to_place) values (item, coalesce(part.mode, 'other'), part.from_place, part.to_place); end if;
    end loop;
  end if;
  if t.owner_id <> app.me() then insert into public.trip_copies (trip_id, user_id) values (source, app.me()) on conflict do nothing; end if;
end $$;

-- One report per person and trip. Only the people who run Tosder can read them.
create function public.report_trip(trip uuid, reason text, note text) returns void language plpgsql security definer set search_path = '' as $$ begin
  if app.me() is null or not exists (select 1 from public.trips t where t.id = trip and app.is_public(t)) then raise exception 'You can''t report this trip.' using errcode = 'insufficient_privilege'; end if;
  insert into public.trip_reports as r (trip_id, user_id, reason, note) values (trip, app.me(), report_trip.reason, nullif(trim(report_trip.note), '')) on conflict (trip_id, user_id) do update set reason = excluded.reason, note = excluded.note, reported_at = now(); end $$;

do $$ declare f text; begin
  foreach f in array array['app.public_card(public.trips)', 'app.is_public(public.trips)', 'public.explore_trips(text, text, boolean, int)', 'public.explore_countries()', 'public.open_public_trip(uuid)', 'public.open_traveller(uuid)', 'public.copy_trip(uuid, uuid, date)', 'public.report_trip(uuid, text, text)'] loop
    execute format('revoke execute on function %s from public', f);
    if f like 'public.%' then execute format('grant execute on function %s to authenticated', f); end if;
    if f like 'public.explore%' or f like 'public.open%' then execute format('grant execute on function %s to anonymous', f); end if;
  end loop; end $$;
