-- A trip can be given its visibility when it is created.
grant insert (visibility) on public.trips to authenticated;
create function app.stamp_new_trip() returns trigger language plpgsql set search_path = '' as $$ begin
  new.published_at := case when new.visibility = 'public' then now() end;
  return new; end $$;
create trigger stamp before insert on public.trips for each row execute function app.stamp_new_trip();

-- Saves a new destination order in one step. The row rules still decide who may do it.
create function public.reorder_destinations(trip uuid, ids uuid[]) returns void language sql security invoker set search_path = '' as $$
  update public.destinations d set position = o.place
  from unnest(ids) with ordinality as o (id, place)
  where d.id = o.id and d.trip_id = trip and d.position is distinct from o.place $$;
revoke execute on function public.reorder_destinations(uuid, uuid[]) from public;
grant execute on function public.reorder_destinations(uuid, uuid[]) to authenticated;
