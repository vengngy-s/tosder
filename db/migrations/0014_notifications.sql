-- Notifications. The database writes them itself, whichever page or device made the change, and never for the person who made it.
-- New messages and invitations have their own places (my_chats, my_invitations), so they are not copied here.
create index on public.notifications (user_id) where read_at is null;

create function app.others(trip uuid) returns setof uuid language sql stable security definer set search_path = '' as $$
  select p.id from (select t.owner_id as id from public.trips t where t.id = trip union select m.user_id from public.trip_members m where m.trip_id = trip) p where p.id is distinct from app.me() $$;
-- What a person chose in Settings. Changes to their own access always arrive.
create function app.wants(person uuid, kind text) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select case when kind in ('role', 'removed', 'deleted') then true when kind in ('expense', 'payment') then s.notify_expenses else s.notify_trip_changes end from public.user_preferences s where s.user_id = person), false) $$;
create function app.notify(person uuid, trip uuid, kind text, details jsonb) returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, trip_id, actor_id, type, data, created_at)
    select person, trip, app.me(), kind, details, clock_timestamp() where app.me() is not null and person <> app.me() and app.wants(person, kind) $$;

create function app.tell_members() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  if tg_op = 'INSERT' then perform app.notify(o, new.trip_id, 'joined', '{}') from app.others(new.trip_id) o;
  elsif tg_op = 'UPDATE' then perform app.notify(new.user_id, new.trip_id, 'role', jsonb_build_object('role', new.role));
  else
    -- They can't open this trip any more, so what happened in it goes too.
    delete from public.notifications n where n.user_id = old.user_id and n.trip_id = old.trip_id;
    perform app.notify(old.user_id, t.id, 'removed', jsonb_build_object('title', t.title)) from public.trips t where t.id = old.trip_id;
    if old.user_id = app.me() then perform app.notify(t.owner_id, t.id, 'left', '{}') from public.trips t where t.id = old.trip_id; end if;
  end if;
  return null; end $$;
create trigger tell after insert or delete on public.trip_members for each row execute function app.tell_members();
create trigger tell_role after update of role on public.trip_members for each row when (new.role <> old.role) execute function app.tell_members();

create function app.tell_trip() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  if new.deleted_at is not null then
    if old.deleted_at is null then perform app.notify(o, new.id, 'deleted', jsonb_build_object('title', new.title)) from app.others(new.id) o; end if;
    return null; end if;
  if new.title <> old.title then perform app.notify(o, new.id, 'renamed', jsonb_build_object('before', old.title, 'after', new.title)) from app.others(new.id) o; end if;
  if (new.start_date, new.end_date) is distinct from (old.start_date, old.end_date) then
    perform app.notify(o, new.id, 'dates', jsonb_build_object('start', new.start_date, 'end', new.end_date)) from app.others(new.id) o; end if;
  if new.visibility = 'public' and old.visibility <> 'public' then perform app.notify(o, new.id, 'public', '{}') from app.others(new.id) o; end if;
  return null; end $$;
create trigger tell after update on public.trips for each row execute function app.tell_trip();

-- Changes to the plan by one person become one line, until it is read or 3 hours old.
create function app.tell_plan() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  now_row jsonb := to_jsonb(new); person uuid; change text := 'added';
begin
  if tg_op = 'UPDATE' then
    if now_row - '{position,updated_at,version}'::text[] = to_jsonb(old) - '{position,updated_at,version}'::text[] then return null; end if;
    change := case when new.deleted_at is not null then 'removed' else 'changed' end;
  end if;
  for person in select app.others(new.trip_id) loop
    continue when app.me() is null or not app.wants(person, 'plan');
    update public.notifications n set created_at = clock_timestamp(), data = jsonb_build_object('name', coalesce(now_row ->> 'title', now_row ->> 'name'),
        'items', case when n.data -> 'items' ? (now_row ->> 'id') then n.data -> 'items' else (n.data -> 'items') || to_jsonb(new.id) end,
        'change', case when change = 'changed' and n.data ->> 'change' = 'added' and n.data -> 'items' = jsonb_build_array(new.id) then 'added' else change end)
      where n.user_id = person and n.trip_id = new.trip_id and n.actor_id = app.me() and n.type = 'plan' and n.read_at is null and n.created_at > now() - interval '3 hours';
    if not found then perform app.notify(person, new.trip_id, 'plan', jsonb_build_object('name', coalesce(now_row ->> 'title', now_row ->> 'name'), 'items', jsonb_build_array(new.id), 'change', change)); end if;
  end loop;
  return null; end $$;
create trigger tell after insert or update on public.itinerary_items for each row execute function app.tell_plan();
create trigger tell after insert or update on public.destinations for each row execute function app.tell_plan();

-- Tells the people who paid or share an expense, once its shares are saved. An expense has one line until it is read.
create function app.tell_expense() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  part record; unseen boolean; change text := case when tg_op = 'INSERT' then 'added' when new.deleted_at is not null then 'deleted' else 'changed' end;
begin
  if app.me() is null then return null; end if;
  for part in select c.user_id, c.paid_amount > 0 as paid, c.owed_amount as share from public.expense_contributions c where c.expense_id = new.id and c.user_id <> app.me() and app.in_trip(new.trip_id, c.user_id) loop
    delete from public.notifications n where n.user_id = part.user_id and n.type = 'expense' and n.data ->> 'expense' = new.id::text and n.read_at is null
      returning n.data ->> 'change' = 'added' and n.actor_id = app.me() into unseen;
    continue when unseen and change = 'deleted';
    perform app.notify(part.user_id, new.trip_id, 'expense', jsonb_build_object('expense', new.id, 'change', case when unseen then 'added' else change end,
      'name', new.description, 'amount', new.amount, 'currency', new.currency, 'share', part.share, 'paid', part.paid));
  end loop;
  return null; end $$;
create constraint trigger tell after insert or update on public.expenses deferrable initially deferred for each row execute function app.tell_expense();

create function app.tell_payment() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  if tg_op = 'UPDATE' and (new.deleted_at is null or old.deleted_at is not null) then return null; end if;
  perform app.notify(x.person, new.trip_id, 'payment', jsonb_build_object('change', case when tg_op = 'INSERT' then 'added' else 'deleted' end, 'amount', new.amount, 'currency', new.currency, 'you_paid', x.person = new.from_user, 'other', p.display_name))
    from (values (new.from_user, new.to_user), (new.to_user, new.from_user)) x(person, other) join public.user_profiles p on p.user_id = x.other where app.in_trip(new.trip_id, x.person);
  return null; end $$;
create trigger tell after insert or update on public.settlements for each row execute function app.tell_payment();

-- The newest ones, or those before a moment. "open" says whether the trip can still be opened.
create function public.my_notifications(before timestamptz default null, most int default 30) returns table (id uuid, type text, data jsonb, trip_id uuid, title text, actor text, unread boolean, created_at timestamptz, open boolean) language sql stable security definer set search_path = '' as $$
  select n.id, n.type, n.data, n.trip_id, coalesce(n.data ->> 'title', t.title), p.display_name, n.read_at is null, n.created_at, app.role_in(n.trip_id) is not null
  from public.notifications n join public.trips t on t.id = n.trip_id left join public.user_profiles p on p.user_id = n.actor_id
  where n.user_id = app.me() and (before is null or n.created_at < before) order by n.created_at desc limit least(most, 50) $$;
-- For the number on the bell: unread ones and waiting invitations.
create function public.notification_count() returns int language sql stable security definer set search_path = '' as $$
  select (select count(*) from (select 1 from public.notifications n where n.user_id = app.me() and n.read_at is null limit 100) x)::int + (i ->> 'waiting')::int + jsonb_array_length(i -> 'invitations') from public.my_invitations() i $$;
-- Marks them as read, and lets go of what is older than 90 days.
create function public.read_notifications(upto timestamptz) returns void language sql security definer set search_path = '' as $$
  delete from public.notifications n where n.user_id = app.me() and n.created_at < now() - interval '90 days';
  update public.notifications n set read_at = now() where n.user_id = app.me() and n.read_at is null and n.created_at <= upto $$;

do $$ declare f text; begin
  foreach f in array array['app.others(uuid)', 'app.wants(uuid, text)', 'app.notify(uuid, uuid, text, jsonb)', 'app.tell_members()', 'app.tell_trip()', 'app.tell_plan()', 'app.tell_expense()', 'app.tell_payment()',
    'public.my_notifications(timestamptz, int)', 'public.notification_count()', 'public.read_notifications(timestamptz)'] loop
    execute format('revoke execute on function %s from public', f);
    if f like 'public.%' then execute format('grant execute on function %s to authenticated', f); end if;
  end loop; end $$;
