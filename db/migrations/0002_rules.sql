-- Version and time stamps, so conflicting offline edits can be detected.
create function app.touch_versioned() returns trigger language plpgsql set search_path = '' as $$ begin new.version := old.version + 1; new.updated_at := clock_timestamp(); return new; end $$;
create function app.touch() returns trigger language plpgsql set search_path = '' as $$ begin new.updated_at := clock_timestamp(); return new; end $$;
do $$ declare t text; begin
  foreach t in array array['trips','destinations','itineraries','itinerary_items','budgets','expenses'] loop
    execute format('create trigger touch before update on public.%I for each row execute function app.touch_versioned()', t); end loop;
  foreach t in array array['user_profiles','user_preferences','trip_members','trip_invitations'] loop
    execute format('create trigger touch before update on public.%I for each row execute function app.touch()', t); end loop;
end $$;

-- At commit, what people paid and what they owe must both equal the expense.
create function app.check_expense() returns trigger language plpgsql security definer set search_path = '' as $$
declare target uuid; total numeric; paid numeric; owed numeric;
begin
  if tg_table_name = 'expenses' then target := new.id; elsif tg_op = 'DELETE' then target := old.expense_id; else target := new.expense_id; end if;
  select amount into total from public.expenses where id = target;
  if not found then return null; end if;
  select coalesce(sum(paid_amount),0), coalesce(sum(owed_amount),0) into paid, owed from public.expense_contributions where expense_id = target;
  if paid <> total or owed <> total then raise exception 'expense does not balance: amount %, paid %, owed %', total, paid, owed using errcode = 'check_violation'; end if;
  return null;
end $$;
create constraint trigger balance after insert or update of amount on expenses deferrable initially deferred for each row execute function app.check_expense();
create constraint trigger balance after insert or update or delete on expense_contributions deferrable initially deferred for each row execute function app.check_expense();

-- Neon doesn't let signed-in roles call auth.uid() by name, so trigger code uses this.
create function app.me() returns uuid language sql stable security definer set search_path = '' as $$ select auth.uid() $$;

-- Who is this person in this trip? The single source of every permission below.
create function app.role_in(trip uuid) returns text language sql stable security definer set search_path = '' as $$
  select case when t.owner_id = (select auth.uid()) then 'owner' else m.role::text end
  from public.trips t left join public.trip_members m on m.trip_id = t.id and m.user_id = (select auth.uid())
  where t.id = trip and t.deleted_at is null $$;
create function app.can(trip uuid, action text) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(case action when 'view' then r is not null when 'chat' then r is not null when 'edit' then r in ('owner','editor') when 'manage' then r = 'owner' end, false)
  from (select app.role_in(trip) as r) x $$;
create function app.trip_of_item(item uuid) returns uuid language sql stable security definer set search_path = '' as $$ select trip_id from public.itinerary_items where id = item $$;
create function app.trip_of_expense(expense uuid) returns uuid language sql stable security definer set search_path = '' as $$ select trip_id from public.expenses where id = expense $$;
create function app.can_see_person(person uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.trips t where t.owner_id = person and t.visibility = 'public' and t.deleted_at is null)
  or exists (select 1 from public.trips t where app.role_in(t.id) is not null and (t.owner_id = person
    or exists (select 1 from public.trip_members m where m.trip_id = t.id and m.user_id = person))
    and (t.owner_id = (select auth.uid()) or exists (select 1 from public.trip_members me where me.trip_id = t.id and me.user_id = (select auth.uid())))) $$;

-- Editors can change a trip's details, but only the owner can publish, hide or delete it.
create function app.guard_trip() returns trigger language plpgsql set search_path = '' as $$ begin
  if current_user = 'authenticated' and (new.visibility, new.deleted_at) is distinct from (old.visibility, old.deleted_at) and old.owner_id is distinct from app.me() then
    raise exception 'Only the trip owner can do that.' using errcode = 'insufficient_privilege'; end if;
  if new.visibility = 'public' and old.visibility <> 'public' then new.published_at := now(); end if;
  return new; end $$;
create trigger guard before update on trips for each row execute function app.guard_trip();

-- Creates the person's records at first sign-in. Safe to call every time.
create function public.start_session() returns public.user_profiles language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); person record; result public.user_profiles;
begin
  if me is null then raise exception 'Please sign in first.' using errcode = 'insufficient_privilege'; end if;
  select name, email, image into person from neon_auth."user" where id = me and "emailVerified";
  if not found then raise exception 'Please confirm your email first.' using errcode = 'insufficient_privilege'; end if;
  insert into public.users (id) values (me) on conflict do nothing;
  insert into public.user_profiles (user_id, display_name, avatar_url) values (me, left(coalesce(nullif(trim(person.name), ''), split_part(person.email, '@', 1)), 80), person.image) on conflict do nothing;
  insert into public.user_preferences (user_id) values (me) on conflict do nothing;
  select * into result from public.user_profiles where user_id = me;
  return result;
end $$;

-- Everything a stranger may see about a trip, and nothing else.
create view public.public_trips with (security_barrier) as
  select t.id, t.title, t.description, t.country_code, t.start_date, t.end_date, t.published_at, p.display_name as traveller, p.avatar_url as traveller_avatar
  from public.trips t join public.user_profiles p on p.user_id = t.owner_id where t.visibility = 'public' and t.deleted_at is null;

-- Row rules. With no matching rule, access is refused.
do $$ declare t text; begin for t in select tablename from pg_tables where schemaname = 'public' loop execute format('alter table public.%I enable row level security', t); end loop; end $$;
create policy own on users for select to authenticated using (id = (select auth.uid()));
create policy seen on user_profiles for select to authenticated using (user_id = (select auth.uid()) or app.can_see_person(user_id));
create policy own on user_profiles for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own on user_preferences for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy view on trips for select to authenticated using (owner_id = (select auth.uid()) or app.can(id, 'view'));
create policy add on trips for insert to authenticated with check (owner_id = (select auth.uid()));
create policy edit on trips for update to authenticated using (owner_id = (select auth.uid()) or app.can(id, 'edit')) with check (owner_id = (select auth.uid()) or app.can(id, 'edit'));
create policy view on trip_members for select to authenticated using (app.can(trip_id, 'view'));
create policy manage on trip_members for update to authenticated using (app.can(trip_id, 'manage')) with check (app.can(trip_id, 'manage'));
create policy leave on trip_members for delete to authenticated using (user_id = (select auth.uid()) or app.can(trip_id, 'manage'));
create policy manage on trip_invitations for select to authenticated using (app.can(trip_id, 'manage'));
do $$ declare t text; begin foreach t in array array['destinations','itineraries','itinerary_items','budgets'] loop
  execute format('create policy view on public.%I for select to authenticated using (app.can(trip_id, ''view''))', t);
  execute format('create policy add on public.%I for insert to authenticated with check (app.can(trip_id, ''edit''))', t);
  execute format('create policy edit on public.%I for update to authenticated using (app.can(trip_id, ''edit'')) with check (app.can(trip_id, ''edit''))', t); end loop;
  foreach t in array array['activities','accommodations','transportation'] loop
  execute format('create policy view on public.%I for select to authenticated using (app.can(app.trip_of_item(item_id), ''view''))', t);
  execute format('create policy edit on public.%I for all to authenticated using (app.can(app.trip_of_item(item_id), ''edit'')) with check (app.can(app.trip_of_item(item_id), ''edit''))', t); end loop; end $$;
create policy view on expense_categories for select to authenticated using (trip_id is null or app.can(trip_id, 'view'));
create policy add on expense_categories for insert to authenticated with check (trip_id is not null and app.can(trip_id, 'edit'));
create policy view on expenses for select to authenticated using (app.can(trip_id, 'view'));
create policy view on expense_contributions for select to authenticated using (app.can(app.trip_of_expense(expense_id), 'view'));
create policy view on trip_media for select to authenticated using (app.can(trip_id, 'view'));
create policy view on messages for select to authenticated using (app.can(trip_id, 'view'));
create policy send on messages for insert to authenticated with check (sender_id = (select auth.uid()) and app.can(trip_id, 'chat'));
create policy own on notifications for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own on sync_operations for select to authenticated using (user_id = (select auth.uid()));
create policy view on trip_activity_log for select to authenticated using (app.can(trip_id, 'view'));

-- Column rights. Anything not listed (owner, trip, version, token hash) can't be changed or read from a browser.
revoke all on all tables in schema public from anonymous, authenticated;
revoke execute on all functions in schema public, app from public;
grant usage on schema public to anonymous, authenticated;
grant usage on schema app to authenticated;
grant execute on all functions in schema app to authenticated;
grant execute on function public.start_session() to authenticated;
grant select on public_trips to anonymous, authenticated;
grant select on users, user_profiles, user_preferences, trips, trip_members, destinations, itineraries, itinerary_items, activities, accommodations, transportation, expense_categories, budgets, expenses, expense_contributions, trip_media, messages, notifications, sync_operations, trip_activity_log to authenticated;
grant select (id, trip_id, invited_by, kind, email, role, status, expires_at, created_at) on trip_invitations to authenticated;
grant update (display_name, bio, avatar_url) on user_profiles to authenticated;
grant update (currency, notify_messages, notify_trip_changes, notify_expenses) on user_preferences to authenticated;
grant insert (id, owner_id, title, description, country_code, start_date, end_date, currency), update (title, description, country_code, start_date, end_date, currency, visibility, deleted_at) on trips to authenticated;
grant update (role), delete on trip_members to authenticated;
grant insert (id, trip_id, name, description, country_code, address, latitude, longitude, position), update (name, description, country_code, address, latitude, longitude, position, deleted_at) on destinations to authenticated;
grant insert (id, trip_id, day, title, notes), update (day, title, notes, deleted_at) on itineraries to authenticated;
grant insert (id, trip_id, itinerary_id, destination_id, category, title, description, notes, location, start_time, end_time, position), update (itinerary_id, destination_id, category, title, description, notes, location, start_time, end_time, position, deleted_at) on itinerary_items to authenticated;
grant insert, update, delete on activities, accommodations, transportation to authenticated;
grant insert (trip_id, slug, name) on expense_categories to authenticated;
grant insert (id, trip_id, category_id, amount, currency), update (amount, currency, deleted_at) on budgets to authenticated;
grant insert (id, trip_id, sender_id, body) on messages to authenticated;
grant update (read_at) on notifications to authenticated;
