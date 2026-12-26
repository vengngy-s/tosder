alter table public.itinerary_items
  alter column created_by set default app.me(),
  add constraint item_text_lengths check (char_length(description) <= 4000 and char_length(notes) <= 4000 and char_length(location) <= 300);
-- Only real web addresses, so a saved link can never run code.
alter table public.activities add constraint activity_website check (website_url ~* '^https?://');
alter table public.accommodations add constraint accommodation_website check (website_url ~* '^https?://');

-- Changing only the order isn't an edit, so it no longer clashes with someone who has the item open.
create or replace function app.touch_versioned() returns trigger language plpgsql set search_path = '' as $$ begin
  if to_jsonb(new) - '{position,updated_at,version}'::text[] is distinct from to_jsonb(old) - '{position,updated_at,version}'::text[] then
    new.version := old.version + 1; else new.version := old.version; end if;
  new.updated_at := clock_timestamp(); return new; end $$;

create function public.reorder_items(itinerary uuid, ids uuid[]) returns void language sql security invoker set search_path = '' as $$
  update public.itinerary_items i set position = o.place
  from unnest(ids) with ordinality as o (id, place)
  where i.id = o.id and i.itinerary_id = itinerary and i.position is distinct from o.place $$;

-- Adds an activity (expected is null) or edits it, together with its day and details.
-- Runs with the caller's own rights, so every row rule still applies.
create function public.save_item(trip uuid, item uuid, expected int, on_day date, fields jsonb, details jsonb) returns void language plpgsql security invoker set search_path = '' as $$
declare
  day_id uuid; old_day uuid; old_start time; ids uuid[]; place int;
  kind public.item_category := (fields ->> 'category')::public.item_category;
  starts time := (fields ->> 'start_time')::time;
begin
  insert into public.itineraries (trip_id, day) values (trip, on_day) on conflict (trip_id, day) where deleted_at is null do nothing;
  select id into day_id from public.itineraries where trip_id = trip and day = on_day and deleted_at is null;
  if expected is null then
    insert into public.itinerary_items (id, trip_id, itinerary_id, destination_id, category, title, description, notes, location, start_time, end_time)
    values (item, trip, day_id, (fields ->> 'destination_id')::uuid, kind, fields ->> 'title', fields ->> 'description', fields ->> 'notes', fields ->> 'location', starts, (fields ->> 'end_time')::time);
  else
    select itinerary_id, start_time into old_day, old_start from public.itinerary_items
      where id = item and trip_id = trip and version = expected and deleted_at is null for update;
    if not found then raise exception 'changed elsewhere' using errcode = 'TS409'; end if;
    update public.itinerary_items set itinerary_id = day_id, destination_id = (fields ->> 'destination_id')::uuid, category = kind, title = fields ->> 'title',
      description = fields ->> 'description', notes = fields ->> 'notes', location = fields ->> 'location', start_time = starts, end_time = (fields ->> 'end_time')::time
      where id = item;
  end if;

  delete from public.activities where item_id = item;
  delete from public.accommodations where item_id = item;
  delete from public.transportation where item_id = item;
  if kind = 'transportation' then
    insert into public.transportation (item_id, mode, from_place, to_place, service_number, booking_reference)
    values (item, coalesce(details ->> 'mode', 'other'), details ->> 'from_place', details ->> 'to_place', details ->> 'service_number', details ->> 'booking_reference');
  elsif kind = 'accommodation' then
    insert into public.accommodations (item_id, booking_reference, website_url, phone) values (item, details ->> 'booking_reference', details ->> 'website_url', details ->> 'phone');
  else
    insert into public.activities (item_id, booking_reference, website_url, phone) values (item, details ->> 'booking_reference', details ->> 'website_url', details ->> 'phone');
  end if;

  -- A new time or day puts the item in time order. Otherwise it stays where it was placed.
  if expected is null or old_day <> day_id or old_start is distinct from starts then
    select coalesce(array_agg(id order by position, created_at), '{}') into ids from public.itinerary_items where itinerary_id = day_id and deleted_at is null and id <> item;
    select coalesce(min(o.n) - 1, cardinality(ids)) into place
      from unnest(ids) with ordinality as o (id, n) join public.itinerary_items i on i.id = o.id where i.start_time > starts;
    perform public.reorder_items(day_id, ids[:place] || item || ids[place + 1:]);
  end if;
end $$;

-- When a whole trip moves and keeps its length, its daily plan moves with it.
create function app.move_plan() returns trigger language plpgsql set search_path = '' as $$
declare shift int := new.start_date - old.start_date;
begin
  if shift <> 0 and coalesce(new.end_date, new.start_date) - new.start_date = coalesce(old.end_date, old.start_date) - old.start_date then
    -- In two steps, so that no two days share a date on the way.
    update public.itineraries set day = day + 1000000 where trip_id = new.id and deleted_at is null;
    update public.itineraries set day = day - 1000000 + shift where trip_id = new.id and deleted_at is null;
  end if;
  return null;
end $$;
create trigger move_plan after update of start_date, end_date on public.trips for each row execute function app.move_plan();

revoke execute on function public.reorder_items(uuid, uuid[]), public.save_item(uuid, uuid, int, date, jsonb, jsonb) from public;
grant execute on function public.reorder_items(uuid, uuid[]), public.save_item(uuid, uuid, int, date, jsonb, jsonb) to authenticated;
