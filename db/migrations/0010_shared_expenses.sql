-- Shared expenses: who paid, equal or custom splits, and paying each other back.
create table public.settlements (
  id uuid primary key default gen_random_uuid(), trip_id uuid not null references public.trips on delete cascade,
  from_user uuid not null references public.users on delete restrict, to_user uuid not null references public.users on delete restrict,
  amount numeric(14,2) not null check (amount > 0), currency char(3) not null check (currency ~ '^[A-Z]{3}$'), paid_on date not null,
  created_by uuid not null references public.users on delete restrict, created_at timestamptz not null default now(), deleted_at timestamptz, check (from_user <> to_user));
create index on public.settlements (trip_id);
alter table public.settlements enable row level security;
create policy view on public.settlements for select to authenticated using (app.can(trip_id, 'view'));
revoke all on public.settlements from anonymous, authenticated;
grant select on public.settlements to authenticated;

create function app.in_trip(trip uuid, person uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.trips t where t.id = trip and t.owner_id = person) or exists (select 1 from public.trip_members m where m.trip_id = trip and m.user_id = person) $$;

-- Everyone in the trip, and people who left but still have a part in its expenses. Their role is null.
create function public.trip_people(trip uuid) returns table (user_id uuid, name text, role text) language sql stable security definer set search_path = '' as $$
  with everyone as (
    select t.owner_id as id, 'owner' as role, 0 as place, t.created_at as since from public.trips t where t.id = trip
    union all select m.user_id, m.role::text, 1, m.joined_at from public.trip_members m where m.trip_id = trip
    union all select x.id, null, 2, null from (
      select c.user_id as id from public.expense_contributions c join public.expenses e on e.id = c.expense_id where e.trip_id = trip and e.deleted_at is null
      union select unnest(array[s.from_user, s.to_user]) from public.settlements s where s.trip_id = trip and s.deleted_at is null) x where not app.in_trip(trip, x.id))
  select e.id, p.display_name, e.role from everyone e join public.user_profiles p on p.user_id = e.id where app.can(trip, 'view') order by e.place, e.since, p.display_name $$;

-- As in 0007, and now also saves who paid and how it is split. Anyone who can edit the trip may record a payment for someone
-- else in it, and the page shows who added it. "split" is {"method": "equal", "people": [ids]} or {"method": "custom",
-- "amounts": {id: amount}}. Without it, the expense belongs to whoever paid.
create or replace function public.save_expense(trip uuid, expense uuid, expected int, fields jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  total numeric(14,2) := (fields ->> 'amount')::numeric;
  kind uuid := (fields ->> 'category_id')::uuid; item uuid := (fields ->> 'item_id')::uuid;
  how public.split_method := coalesce(fields #>> '{split,method}', 'none')::public.split_method;
  payer uuid := (fields ->> 'paid_by')::uuid; before uuid[] := '{}'; shares jsonb;
begin
  if not app.can(trip, 'edit') then raise exception 'You can''t change this trip.' using errcode = 'insufficient_privilege'; end if;
  if kind is not null and not exists (select 1 from public.expense_categories c where c.id = kind and (c.trip_id is null or c.trip_id = trip))
    or item is not null and not exists (select 1 from public.itinerary_items i where i.id = item and i.trip_id = trip) then
    raise exception 'unknown category or activity' using errcode = 'check_violation'; end if;
  if expected is null then
    insert into public.expenses (id, trip_id, category_id, item_id, description, amount, currency, paid_on, split_method, created_by)
    values (expense, trip, kind, item, trim(fields ->> 'description'), total, fields ->> 'currency', (fields ->> 'paid_on')::date, how, app.me());
  else
    -- A page opened before splits existed doesn't send one, and must not undo it.
    update public.expenses set category_id = kind, item_id = item, description = trim(fields ->> 'description'), amount = total, currency = fields ->> 'currency', paid_on = (fields ->> 'paid_on')::date, split_method = how
      where id = expense and trip_id = trip and version = expected and deleted_at is null and (how <> 'none' or split_method = 'none');
    if not found then raise exception 'changed elsewhere' using errcode = 'TS409'; end if;
    select array_agg(c.user_id) into before from public.expense_contributions c where c.expense_id = expense;
    payer := coalesce(payer, (select c.user_id from public.expense_contributions c where c.expense_id = expense and c.paid_amount > 0 limit 1));
  end if;
  payer := coalesce(payer, app.me());

  if how = 'none' then shares := jsonb_build_object(payer, total);
  elsif how = 'custom' then
    select jsonb_object_agg(key, value::numeric(14,2)) into shares from jsonb_each_text(fields #> '{split,amounts}') where value::numeric <> 0;
    if (select sum(value::numeric) from jsonb_each_text(shares)) is distinct from total then perform app.say('The shares must add up to the whole amount.'); end if;
  else
    -- Cents that don't divide go to different people for different expenses, so it evens out.
    select jsonb_object_agg(id, (floor(total * 100 / n) + case when place <= total * 100 - floor(total * 100 / n) * n then 1 else 0 end) / 100) into shares
      from (select id, count(*) over () as n, row_number() over (order by md5(expense::text || id::text)) as place
        from (select distinct value::uuid as id from jsonb_array_elements_text(fields #> '{split,people}')) p) x;
    if shares is null then perform app.say('Choose at least one person to split this between.'); end if;
  end if;
  if exists (select 1 from (select payer as id union select key::uuid from jsonb_each_text(shares)) p where id <> all (before) and not app.in_trip(trip, id)) then
    perform app.say('Someone you chose is no longer in this trip. Refresh the page and try again.'); end if;

  delete from public.expense_contributions where expense_id = expense;
  insert into public.expense_contributions (expense_id, user_id, paid_amount, owed_amount)
    select expense, id, case when id = payer then total else 0 end, coalesce((shares ->> id::text)::numeric, 0) from (select payer as id union select key::uuid from jsonb_each_text(shares)) p;
end $$;

-- Records money one person gave another. "seen" is how many payments the page showed, so two people can't record the same one.
create function public.save_settlement(trip uuid, payer uuid, receiver uuid, value numeric, money text, day date, seen int) returns void language plpgsql security definer set search_path = '' as $$ begin
  if not app.can(trip, 'edit') then raise exception 'You can''t change this trip.' using errcode = 'insufficient_privilege'; end if;
  perform 1 from public.trips where id = trip for update;
  if (select count(*) from public.settlements s where s.trip_id = trip and s.deleted_at is null) <> seen then raise exception 'changed elsewhere' using errcode = 'TS409'; end if;
  if (select count(*) from public.trip_people(trip) p where p.user_id in (payer, receiver)) <> 2 then raise exception 'unknown person' using errcode = 'check_violation'; end if;
  insert into public.settlements (trip_id, from_user, to_user, amount, currency, paid_on, created_by) values (trip, payer, receiver, value, money, day, app.me());
end $$;
create function public.delete_settlement(settlement uuid) returns void language plpgsql security definer set search_path = '' as $$ begin
  if not app.can((select trip_id from public.settlements where id = settlement), 'edit') then raise exception 'You can''t change this trip.' using errcode = 'insufficient_privilege'; end if;
  update public.settlements set deleted_at = now() where id = settlement and deleted_at is null; end $$;

revoke execute on function app.in_trip(uuid, uuid), public.trip_people(uuid), public.save_settlement(uuid, uuid, uuid, numeric, text, date, int), public.delete_settlement(uuid) from public;
grant execute on function public.trip_people(uuid), public.save_settlement(uuid, uuid, uuid, numeric, text, date, int), public.delete_settlement(uuid) to authenticated;
