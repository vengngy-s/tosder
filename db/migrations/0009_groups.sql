-- Group trips: invitations by email or join link, and leaving or removing people.
-- The owner can copy a link again, so it is kept as it is. Only the owner can read it. (No invitation existed before this.)
alter table public.trip_invitations rename column token_hash to token;
alter table public.trip_invitations alter column token set default replace(gen_random_uuid()::text, '-', '');
grant select (token) on public.trip_invitations to authenticated;

-- A visitor's pass has the ID "anonymous", which is nobody.
create or replace function app.me() returns uuid language sql stable set search_path = '' as $$
  select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', 'anonymous')::uuid $$;

-- Error code TS400 means the message is written for the person using Tosder.
create function app.say(message text) returns void language plpgsql set search_path = '' as $$ begin raise exception '%', message using errcode = 'TS400'; end $$;
create function app.my_email(only_confirmed boolean) returns text language sql stable security definer set search_path = '' as $$
  select lower(email) from neon_auth."user" where id = app.me() and ("emailVerified" or not only_confirmed) $$;
create function app.must_manage(trip uuid) returns void language plpgsql security definer set search_path = '' as $$ begin
  if not app.can(trip, 'manage') then raise exception 'Only the trip owner can do that.' using errcode = 'insufficient_privilege'; end if;
  perform 1 from public.trips where id = trip for update; end $$;

-- Invites one address. Tosder sends no email: the owner passes on the link, and the person also sees the invitation in Tosder.
create function public.invite_by_email(trip uuid, address text, may public.member_role) returns void language plpgsql security definer set search_path = '' as $$
declare email_address text := lower(trim(address)); begin
  perform app.must_manage(trip);
  if email_address !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(email_address) > 254 then perform app.say('Enter a valid email address.'); end if;
  if email_address = app.my_email(false) then perform app.say('That is your own email. You are already in this trip.'); end if;
  if exists (select 1 from public.trip_members m join neon_auth."user" u on u.id = m.user_id where m.trip_id = trip and lower(u.email) = email_address) then
    perform app.say('That person is already in this trip.'); end if;
  update public.trip_invitations i set status = 'revoked' where i.trip_id = trip and lower(i.email) = email_address and i.status = 'pending';
  if (select count(*) from public.trip_invitations i where i.trip_id = trip and i.kind = 'email' and i.status = 'pending' and i.expires_at > now()) >= 50 then
    perform app.say('50 invitations are waiting for an answer. Cancel some before you add more.'); end if;
  insert into public.trip_invitations (trip_id, invited_by, kind, email, role, expires_at) values (trip, app.me(), 'email', email_address, may, now() + interval '14 days');
end $$;

-- One join link at a time. A new one replaces the old one.
create function public.make_join_link(trip uuid, may public.member_role) returns void language plpgsql security definer set search_path = '' as $$ begin
  perform app.must_manage(trip);
  if (select visibility from public.trips where id = trip) = 'private' then perform app.say('A private trip has no join link. Change its visibility to Invite Only first.'); end if;
  update public.trip_invitations i set status = 'revoked' where i.trip_id = trip and i.kind = 'link' and i.status = 'pending';
  insert into public.trip_invitations (trip_id, invited_by, kind, role, expires_at) values (trip, app.me(), 'link', may, now() + interval '30 days');
end $$;
create function public.cancel_invitation(invitation uuid) returns void language plpgsql security definer set search_path = '' as $$ begin
  perform app.must_manage((select trip_id from public.trip_invitations where id = invitation));
  update public.trip_invitations set status = 'revoked' where id = invitation and status = 'pending'; end $$;

-- A link must not let a removed person back in, or stay open when a trip becomes private.
create function app.close_links() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  if tg_table_name = 'trips' then update public.trip_invitations set status = 'revoked' where trip_id = new.id and kind = 'link' and status = 'pending';
  elsif old.user_id is distinct from app.me() then update public.trip_invitations set status = 'revoked' where trip_id = old.trip_id and kind = 'link' and status = 'pending'; end if;
  return null; end $$;
create trigger close_links after update of visibility on public.trips for each row when (new.visibility = 'private' and old.visibility <> 'private') execute function app.close_links();
create trigger close_links after delete on public.trip_members for each row execute function app.close_links();

-- What an invited person may see before joining.
create function app.invitation_card(i public.trip_invitations) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', i.id, 'kind', i.kind, 'role', i.role, 'trip_id', t.id, 'title', t.title, 'country_code', t.country_code, 'start_date', t.start_date, 'end_date', t.end_date,
    'inviter', p.display_name, 'people', 1 + (select count(*) from public.trip_members m where m.trip_id = t.id),
    'destinations', coalesce((select jsonb_agg(jsonb_build_object('name', d.name, 'country_code', d.country_code) order by d.position) from public.destinations d where d.trip_id = t.id and d.deleted_at is null), '[]'))
  from public.trips t join public.user_profiles p on p.user_id = t.owner_id where t.id = i.trip_id and t.deleted_at is null $$;

-- Opens a link. "closed" says nothing about the trip.
create function public.see_invitation(secret text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare i public.trip_invitations; card jsonb; state text; begin
  select * into i from public.trip_invitations where token = secret;
  card := app.invitation_card(i);
  if card is null then return jsonb_build_object('state', 'closed'); end if;
  if app.role_in(i.trip_id) is not null then return card || jsonb_build_object('state', 'joined'); end if;
  if i.status <> 'pending' or i.expires_at <= now() then return jsonb_build_object('state', 'closed'); end if;
  state := case when i.kind = 'email' and app.me() is not null and app.my_email(false) is distinct from i.email then 'other_email' else 'open' end;
  return card || jsonb_build_object('state', state, 'email', regexp_replace(i.email, '^(.).*@', '\1•••@'));
end $$;

-- Invitations sent to this person's address. An unconfirmed address proves nothing, so it only learns that something is waiting.
create function public.my_invitations() returns jsonb language sql stable security definer set search_path = '' as $$
  with mine as (select i, i.created_at from public.trip_invitations i where i.kind = 'email' and i.email = app.my_email(false) and i.status = 'pending' and i.expires_at > now() and app.role_in(i.trip_id) is null),
  cards as (select app.invitation_card(i) as card, created_at from mine)
  select case when app.my_email(true) is null then jsonb_build_object('waiting', count(card), 'invitations', '[]'::jsonb)
    else jsonb_build_object('waiting', 0, 'invitations', coalesce(jsonb_agg(card order by created_at desc) filter (where card is not null), '[]')) end from cards $$;

-- Joins or declines. Knowing the secret link is enough for the right address; without it, the address must be confirmed.
create function public.answer_invitation(invitation uuid, secret text, accept boolean) returns uuid language plpgsql security definer set search_path = '' as $$
declare i public.trip_invitations; begin
  if app.me() is null then raise exception 'Please sign in first.' using errcode = 'insufficient_privilege'; end if;
  select * into i from public.trip_invitations where case when secret is not null then token = secret else id = invitation and kind = 'email' and email = app.my_email(true) end for update;
  if app.role_in(i.trip_id) is not null then return i.trip_id; end if;
  if i.id is null or i.status <> 'pending' or i.expires_at <= now() or app.invitation_card(i) is null then perform app.say('This invitation no longer works. Ask the trip owner for a new one.'); end if;
  if i.kind = 'email' and i.email is distinct from app.my_email(false) then perform app.say('This invitation is for another email address.'); end if;
  if accept then
    if (select count(*) from public.trip_members where trip_id = i.trip_id) >= 99 then perform app.say('This trip is full. A trip can have 100 people.'); end if;
    insert into public.trip_members (trip_id, user_id, role) values (i.trip_id, app.me(), i.role) on conflict do nothing;
  end if;
  if i.kind = 'email' then update public.trip_invitations set status = case when accept then 'accepted' else 'declined' end::public.invitation_status where id = i.id; end if;
  return i.trip_id;
end $$;

do $$ declare f text; begin
  foreach f in array array['public.invite_by_email(uuid, text, public.member_role)', 'public.make_join_link(uuid, public.member_role)', 'public.cancel_invitation(uuid)', 'public.my_invitations()', 'public.answer_invitation(uuid, text, boolean)', 'public.see_invitation(text)',
    'app.say(text)', 'app.my_email(boolean)', 'app.must_manage(uuid)', 'app.close_links()', 'app.invitation_card(public.trip_invitations)'] loop
    execute format('revoke execute on function %s from public', f); 
    if f like 'public.%' then execute format('grant execute on function %s to authenticated', f); end if;
  end loop; end $$;
grant execute on function public.see_invitation(text) to anonymous;
