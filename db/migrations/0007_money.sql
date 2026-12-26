-- What an activity should cost, and whether it is booked. Null means nobody has said.
-- Every kind of activity can have a cost, so it lives here. activities.estimated_cost is unused.
alter table public.itinerary_items
  add column estimated_cost numeric(14,2) check (estimated_cost >= 0),
  add column estimated_currency char(3) check (estimated_currency ~ '^[A-Z]{3}$'),
  add column booked boolean,
  add constraint cost_has_currency check ((estimated_cost is null) = (estimated_currency is null));
grant insert (estimated_cost, estimated_currency, booked), update (estimated_cost, estimated_currency, booked) on public.itinerary_items to authenticated;

alter table public.trips add constraint trip_currency check (currency ~ '^[A-Z]{3}$');
alter table public.budgets add constraint budget_currency check (currency ~ '^[A-Z]{3}$');
alter table public.expenses add constraint expense_currency check (currency ~ '^[A-Z]{3}$');
-- People don't always remember when they paid.
alter table public.expenses alter column paid_on drop not null;
create index on public.expenses (item_id);

-- One rate per pair of currencies in a trip, stored the way round it was typed: 1 from = rate to.
create table public.exchange_rates (
  trip_id uuid not null references public.trips on delete cascade, from_currency char(3) not null check (from_currency ~ '^[A-Z]{3}$'), to_currency char(3) not null check (to_currency ~ '^[A-Z]{3}$'),
  rate numeric(20,8) not null check (rate > 0), created_at timestamptz not null default now(), check (from_currency <> to_currency));
create unique index one_rate_per_pair on public.exchange_rates (trip_id, least(from_currency, to_currency), greatest(from_currency, to_currency));
alter table public.exchange_rates enable row level security;
create policy view on public.exchange_rates for select to authenticated using (app.can(trip_id, 'view'));
create policy add on public.exchange_rates for insert to authenticated with check (app.can(trip_id, 'edit'));
create policy remove on public.exchange_rates for delete to authenticated using (app.can(trip_id, 'edit'));
revoke all on public.exchange_rates from anonymous, authenticated;
grant select, insert (trip_id, from_currency, to_currency, rate), delete on public.exchange_rates to authenticated;

create function public.save_rate(trip uuid, base text, other text, value numeric) returns void language sql security invoker set search_path = '' as $$
  delete from public.exchange_rates where trip_id = trip and (from_currency, to_currency) in ((base, other), (other, base));
  insert into public.exchange_rates (trip_id, from_currency, to_currency, rate) values (trip, base, other, value) $$;

-- Sets the trip's main currency and its planned amounts together. The key is a category, or "total" for the
-- whole trip. A null amount removes that budget.
create function public.save_budgets(trip uuid, money text, amounts jsonb) returns void language plpgsql security invoker set search_path = '' as $$
declare entry record; kind uuid;
begin
  update public.trips set currency = money where id = trip and currency <> money;
  for entry in select key, value::numeric as amount from jsonb_each_text(amounts) loop
    kind := nullif(entry.key, 'total')::uuid;
    if kind is not null and not exists (select 1 from public.expense_categories c where c.id = kind and (c.trip_id is null or c.trip_id = trip)) then
      raise exception 'unknown category' using errcode = 'check_violation'; end if;
    if entry.amount is null then
      update public.budgets set deleted_at = now() where trip_id = trip and category_id is not distinct from kind and deleted_at is null;
    else
      insert into public.budgets (trip_id, category_id, amount, currency) values (trip, kind, entry.amount, money)
      on conflict (trip_id, category_id) do update set amount = excluded.amount, currency = excluded.currency, deleted_at = null;
    end if;
  end loop;
end $$;

-- Browsers can't write expenses directly, so nobody can invent a payment or a debt for someone else.
-- Adds an expense (expected is null) paid by the caller, or edits it and keeps whoever paid.
create function public.save_expense(trip uuid, expense uuid, expected int, fields jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  total numeric(14,2) := (fields ->> 'amount')::numeric;
  kind uuid := (fields ->> 'category_id')::uuid; item uuid := (fields ->> 'item_id')::uuid;
begin
  if not app.can(trip, 'edit') then raise exception 'You can''t change this trip.' using errcode = 'insufficient_privilege'; end if;
  if kind is not null and not exists (select 1 from public.expense_categories c where c.id = kind and (c.trip_id is null or c.trip_id = trip))
    or item is not null and not exists (select 1 from public.itinerary_items i where i.id = item and i.trip_id = trip) then
    raise exception 'unknown category or activity' using errcode = 'check_violation'; end if;
  if expected is null then
    insert into public.expenses (id, trip_id, category_id, item_id, description, amount, currency, paid_on, created_by)
    values (expense, trip, kind, item, trim(fields ->> 'description'), total, fields ->> 'currency', (fields ->> 'paid_on')::date, app.me());
    insert into public.expense_contributions (expense_id, user_id, paid_amount, owed_amount) values (expense, app.me(), total, total);
  else
    update public.expenses set category_id = kind, item_id = item, description = trim(fields ->> 'description'), amount = total, currency = fields ->> 'currency', paid_on = (fields ->> 'paid_on')::date
      where id = expense and trip_id = trip and version = expected and deleted_at is null and split_method = 'none';
    if not found then raise exception 'changed elsewhere' using errcode = 'TS409'; end if;
    update public.expense_contributions set paid_amount = total, owed_amount = total where expense_id = expense;
  end if;
end $$;

create function public.delete_expense(expense uuid, expected int) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.can(app.trip_of_expense(expense), 'edit') then raise exception 'You can''t change this trip.' using errcode = 'insufficient_privilege'; end if;
  update public.expenses set deleted_at = now() where id = expense and version = expected and deleted_at is null;
  if not found then raise exception 'changed elsewhere' using errcode = 'TS409'; end if;
end $$;

-- As in 0006, and now also saves the cost and whether it is booked.
create or replace function public.save_item(trip uuid, item uuid, expected int, on_day date, fields jsonb, details jsonb) returns void language plpgsql security invoker set search_path = '' as $$
declare
  day_id uuid; old_day uuid; old_start time; ids uuid[]; place int;
  kind public.item_category := (fields ->> 'category')::public.item_category;
  starts time := (fields ->> 'start_time')::time;
begin
  insert into public.itineraries (trip_id, day) values (trip, on_day) on conflict (trip_id, day) where deleted_at is null do nothing;
  select id into day_id from public.itineraries where trip_id = trip and day = on_day and deleted_at is null;
  if expected is null then
    insert into public.itinerary_items (id, trip_id, itinerary_id, destination_id, category, title, description, notes, location, start_time, end_time, estimated_cost, estimated_currency, booked)
    values (item, trip, day_id, (fields ->> 'destination_id')::uuid, kind, fields ->> 'title', fields ->> 'description', fields ->> 'notes', fields ->> 'location', starts, (fields ->> 'end_time')::time,
      (fields ->> 'estimated_cost')::numeric, fields ->> 'estimated_currency', (fields ->> 'booked')::boolean);
  else
    select itinerary_id, start_time into old_day, old_start from public.itinerary_items
      where id = item and trip_id = trip and version = expected and deleted_at is null for update;
    if not found then raise exception 'changed elsewhere' using errcode = 'TS409'; end if;
    update public.itinerary_items set itinerary_id = day_id, destination_id = (fields ->> 'destination_id')::uuid, category = kind, title = fields ->> 'title',
      description = fields ->> 'description', notes = fields ->> 'notes', location = fields ->> 'location', start_time = starts, end_time = (fields ->> 'end_time')::time,
      estimated_cost = (fields ->> 'estimated_cost')::numeric, estimated_currency = fields ->> 'estimated_currency', booked = (fields ->> 'booked')::boolean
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

revoke execute on function public.save_rate(uuid, text, text, numeric), public.save_budgets(uuid, text, jsonb), public.save_expense(uuid, uuid, int, jsonb), public.delete_expense(uuid, int) from public;
grant execute on function public.save_rate(uuid, text, text, numeric), public.save_budgets(uuid, text, jsonb), public.save_expense(uuid, uuid, int, jsonb), public.delete_expense(uuid, int) to authenticated;
