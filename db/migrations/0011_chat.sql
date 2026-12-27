-- Group chat: what's new since last time, what each person has read, and deleting your own message.
-- An open chat asks for what changed since it last looked, so a deleted message must count as a change.
alter table public.messages add column changed_at timestamptz not null default now();
create index on public.messages (trip_id, changed_at);
alter table public.messages drop constraint messages_body_check;
alter table public.messages add constraint messages_body_check check (case when deleted_at is null then char_length(body) <= 4000 and body ~ '\S' else body = '' end);

create table public.trip_reads (trip_id uuid not null references public.trips on delete cascade, user_id uuid not null references public.users on delete cascade, read_at timestamptz not null, primary key (trip_id, user_id));
alter table public.trip_reads enable row level security;
revoke all on public.trip_reads from anonymous, authenticated;

-- The text of a deleted message is really gone. Its place in the chat stays.
create function public.delete_message(message uuid) returns void language plpgsql security definer set search_path = '' as $$ begin
  update public.messages set body = '', deleted_at = now(), changed_at = clock_timestamp()
    where id = message and sender_id = app.me() and app.can(trip_id, 'chat') and deleted_at is null;
  if not found then raise exception 'You can only delete your own messages.' using errcode = 'insufficient_privilege'; end if; end $$;

-- Remembers how far this person has read. It never goes back.
create function public.mark_read(trip uuid, upto timestamptz) returns void language plpgsql security definer set search_path = '' as $$ begin
  if not app.can(trip, 'chat') then raise exception 'You are not in this trip.' using errcode = 'insufficient_privilege'; end if;
  insert into public.trip_reads values (trip, app.me(), least(upto, now())) on conflict (trip_id, user_id) do update set read_at = greatest(trip_reads.read_at, excluded.read_at); end $$;

-- Every group chat this person is in: the last message, and how many new ones (at most 100). What was said before they joined isn't new.
create function public.my_chats() returns table (trip_id uuid, unread int, last_at timestamptz, last_body text, last_deleted boolean, last_sender uuid, last_name text) language sql stable security definer set search_path = '' as $$
  with mine as (
    select t.id, t.created_at as since from public.trips t where t.owner_id = app.me() and t.deleted_at is null
      and (exists (select 1 from public.trip_members m where m.trip_id = t.id) or exists (select 1 from public.messages x where x.trip_id = t.id))
    union all select t.id, m.joined_at from public.trip_members m join public.trips t on t.id = m.trip_id where m.user_id = app.me() and t.deleted_at is null)
  select mine.id, new.n, last.created_at, left(last.body, 200), last.deleted_at is not null, last.sender_id, p.display_name
  from mine left join public.trip_reads r on r.trip_id = mine.id and r.user_id = app.me()
  cross join lateral (select count(*)::int as n from (select 1 from public.messages x where x.trip_id = mine.id and x.created_at > coalesce(r.read_at, mine.since) and x.sender_id <> app.me() and x.deleted_at is null limit 100) x) new
  left join lateral (select * from public.messages x where x.trip_id = mine.id order by x.created_at desc limit 1) last on true
  left join public.user_profiles p on p.user_id = last.sender_id $$;

-- Names for a chat: everyone in the trip, and anyone who wrote in it and then left.
create function public.chat_people(trip uuid) returns table (user_id uuid, name text, here boolean) language sql stable security definer set search_path = '' as $$
  select p.user_id, p.display_name, app.in_trip(trip, p.user_id) from public.user_profiles p where app.can(trip, 'view') and p.user_id in (
    select t.owner_id from public.trips t where t.id = trip union select m.user_id from public.trip_members m where m.trip_id = trip union select x.sender_id from public.messages x where x.trip_id = trip) $$;

revoke execute on function public.delete_message(uuid), public.mark_read(uuid, timestamptz), public.my_chats(), public.chat_people(uuid) from public;
grant execute on function public.delete_message(uuid), public.mark_read(uuid, timestamptz), public.my_chats(), public.chat_people(uuid) to authenticated;
