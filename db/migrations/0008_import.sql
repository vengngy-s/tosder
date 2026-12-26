-- Saves a whole trip from a file: all of it, or nothing. Runs with the caller's own rights and through the same
-- functions as the site. The browser chooses the ids, so sending the same trip twice can't create it twice.
create function public.import_trip(plan jsonb) returns void language plpgsql security invoker set search_path = '' as $$
declare trip uuid := (plan ->> 'id')::uuid; entry jsonb;
begin
  if jsonb_array_length(plan -> 'items') > 1000 or jsonb_array_length(plan -> 'destinations') > 200 or jsonb_array_length(plan -> 'expenses') > 1000 then
    raise exception 'too many rows' using errcode = 'check_violation'; end if;
  insert into public.trips (id, owner_id, title, description, country_code, start_date, end_date, currency)
  values (trip, app.me(), plan ->> 'title', plan ->> 'description', plan ->> 'country_code', (plan ->> 'start_date')::date, (plan ->> 'end_date')::date, plan ->> 'currency');
  insert into public.destinations (id, trip_id, name, country_code, position)
  select (d ->> 'id')::uuid, trip, d ->> 'name', d ->> 'country_code', n from jsonb_array_elements(plan -> 'destinations') with ordinality as x (d, n);
  for entry in select value from jsonb_array_elements(plan -> 'items') loop
    perform public.save_item(trip, (entry ->> 'id')::uuid, null, (entry ->> 'day')::date, entry -> 'fields', entry -> 'details');
  end loop;
  perform public.save_budgets(trip, plan ->> 'currency', plan -> 'budgets');
  for entry in select value from jsonb_array_elements(plan -> 'rates') loop
    perform public.save_rate(trip, entry ->> 'from_currency', entry ->> 'to_currency', (entry ->> 'rate')::numeric);
  end loop;
  for entry in select value from jsonb_array_elements(plan -> 'expenses') loop
    perform public.save_expense(trip, (entry ->> 'id')::uuid, null, entry);
  end loop;
end $$;
revoke execute on function public.import_trip(jsonb) from public;
grant execute on function public.import_trip(jsonb) to authenticated;
