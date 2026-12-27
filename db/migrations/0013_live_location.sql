-- Where people in a trip are, while they choose to share it. Only the latest place is kept, never a trail.
create table public.live_locations (
  trip_id uuid not null references public.trips on delete cascade, user_id uuid not null references public.users on delete cascade,
  lat double precision not null check (lat between -90 and 90), lng double precision not null check (lng between -180 and 180),
  accuracy int not null check (accuracy between 0 and 100000), moved_at timestamptz not null default now(), until timestamptz not null, primary key (trip_id, user_id));
alter table public.live_locations enable row level security;
revoke all on public.live_locations from anonymous, authenticated;

-- Erases what may not be shown any more: sharing that ended, and people who left. Every open chat does this for the whole of Tosder.
create function app.erase_locations() returns void language sql security definer set search_path = '' as $$
  delete from public.live_locations l where l.until <= now() or not app.in_trip(l.trip_id, l.user_id) $$;

-- Starts sharing for 15 minutes, 1 hour or 8 hours. Without "minutes" it only moves a place that is already shared, so an old page
-- can't start again by itself. Returns when sharing ends, or null when it has ended.
create function public.share_location(trip uuid, lat float8, lng float8, accuracy float8, minutes int default null) returns timestamptz language plpgsql security definer set search_path = '' as $$
declare ends timestamptz; near int := least(100000, greatest(0, round(coalesce(share_location.accuracy, 100000))));
begin
  if not app.can(trip, 'chat') then raise exception 'You are not in this trip.' using errcode = 'insufficient_privilege'; end if;
  if minutes is null then
    update public.live_locations l set lat = share_location.lat, lng = share_location.lng, accuracy = near, moved_at = now() where l.trip_id = trip and l.user_id = app.me() and l.until > now() returning l.until into ends;
  else
    if minutes not in (15, 60, 480) then raise exception 'unknown time' using errcode = 'check_violation'; end if;
    insert into public.live_locations as l values (trip, app.me(), share_location.lat, share_location.lng, near, now(), now() + make_interval(mins => minutes))
      on conflict (trip_id, user_id) do update set lat = excluded.lat, lng = excluded.lng, accuracy = excluded.accuracy, moved_at = now(), until = excluded.until returning l.until into ends;
  end if;
  return ends;
end $$;

-- Stops in one trip, or everywhere.
create function public.stop_sharing(trip uuid default null) returns void language sql security definer set search_path = '' as $$
  delete from public.live_locations l where l.user_id = app.me() and (trip is null or l.trip_id = trip) $$;

create function public.trip_locations(trip uuid) returns table (user_id uuid, name text, lat float8, lng float8, accuracy int, moved_at timestamptz, until timestamptz) language plpgsql security definer set search_path = '' as $$ begin
  perform app.erase_locations();
  return query select l.user_id, p.display_name, l.lat, l.lng, l.accuracy, l.moved_at, l.until from public.live_locations l join public.user_profiles p on p.user_id = l.user_id
    where l.trip_id = trip and app.can(trip, 'chat') order by p.display_name; end $$;

revoke execute on function app.erase_locations(), public.share_location(uuid, float8, float8, float8, int), public.stop_sharing(uuid), public.trip_locations(uuid) from public;
grant execute on function public.share_location(uuid, float8, float8, float8, int), public.stop_sharing(uuid), public.trip_locations(uuid) to authenticated;
