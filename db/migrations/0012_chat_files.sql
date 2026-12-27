-- Photos and voice messages in a chat. The bytes are in Neon's file storage, under the file's id. The function "files" gives out
-- short-lived links, and asks here first, as the person who wants one (functions/files).
create table public.chat_files (
  id uuid primary key, trip_id uuid not null references public.trips on delete cascade, uploaded_by uuid not null references public.users on delete restrict,
  kind text not null check (kind in ('photo', 'voice')), type text not null, size int not null check (size between 1 and 4000000),
  small_size int check (small_size between 1 and 300000), width int, height int, seconds numeric(5,1), created_at timestamptz not null default now(),
  check ((case kind when 'photo' then type = 'image/jpeg' and small_size > 0 and width between 1 and 4000 and height between 1 and 4000 and seconds is null
    else type in ('audio/mp4', 'audio/webm', 'audio/ogg') and seconds between 0 and 125 and small_size is null and width is null and height is null end) is true));
create index on public.chat_files (trip_id);
create index on public.chat_files (uploaded_by, created_at);
alter table public.chat_files enable row level security;
create policy view on public.chat_files for select to authenticated using (app.can(trip_id, 'view'));
revoke all on public.chat_files from anonymous, authenticated;
grant select on public.chat_files to authenticated;

-- A message is text, or one file.
alter table public.messages add column file_id uuid unique references public.chat_files on delete set null;
alter table public.messages drop constraint messages_body_check;
alter table public.messages add constraint messages_body_check check (case when deleted_at is not null or file_id is not null then body = '' else char_length(body) <= 4000 and body ~ '\S' end);
grant insert (file_id) on public.messages to authenticated;
create function app.my_file(file uuid, trip uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.chat_files f where f.id = file and f.trip_id = trip and f.uploaded_by = app.me()) $$;
alter policy send on public.messages with check (sender_id = app.me() and app.can(trip_id, 'chat') and (file_id is null or app.my_file(file_id, trip_id)));

-- Bytes given out per day. Neon's free plan stops the whole project at 5 GB a month, so Tosder pauses photos and voice before that.
create table app.traffic (day date primary key, bytes bigint not null);

-- Makes room for one file. Doing it again for the same file is fine: the upload may have failed.
create function public.new_file(trip uuid, file uuid, fields jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare today record;
begin
  if not app.can(trip, 'chat') then raise exception 'You are not in this trip.' using errcode = 'insufficient_privilege'; end if;
  if app.my_file(file, trip) then return; end if;
  if (select coalesce(sum(f.size::bigint + coalesce(f.small_size, 0)), 0) from public.chat_files f) > 4500000000 then perform app.say('Tosder has no room for more photos and voice messages right now.'); end if;
  select count(*) as files, coalesce(sum(f.size), 0) as bytes into today from public.chat_files f where f.uploaded_by = app.me() and f.created_at > now() - interval '1 day';
  if today.files >= 200 or today.bytes > 150000000 then perform app.say('You have sent a lot today. You can send more photos and voice messages tomorrow.'); end if;
  insert into public.chat_files (id, trip_id, uploaded_by, kind, type, size, small_size, width, height, seconds)
    select file, trip, app.me(), x.kind, x.type, x.size, x.small_size, x.width, x.height, x.seconds from jsonb_to_record(fields) x(kind text, type text, size int, small_size int, width int, height int, seconds numeric);
end $$;

-- Which of these files this person may open now. A deleted message closes its file at once.
create function public.open_files(files uuid[], small boolean) returns setof uuid language plpgsql security definer set search_path = '' as $$
declare found uuid[]; bytes bigint;
begin
  if cardinality(files) > 50 then raise exception 'too many files' using errcode = 'check_violation'; end if;
  select array_agg(f.id), sum(case when small then coalesce(f.small_size, f.size) else f.size end) into found, bytes from public.chat_files f
    where f.id = any (files) and app.can(f.trip_id, 'view') and exists (select 1 from public.messages m where m.file_id = f.id and m.deleted_at is null);
  if found is null then return; end if;
  if (select coalesce(sum(t.bytes), 0) from app.traffic t where t.day > current_date - 31) + bytes > 4000000000 then
    perform app.say('Photos and voice messages are paused, because Tosder reached its monthly limit. Text still works.'); end if;
  insert into app.traffic as t values (current_date, bytes) on conflict (day) do update set bytes = t.bytes + excluded.bytes;
  return query select unnest(found);
end $$;

-- Files nobody can open any more: their message was deleted, or never sent. The function "files" removes them from storage, then from here.
create function app.is_unused(file uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.messages m where m.file_id = file and m.deleted_at is null)
    and exists (select 1 from public.chat_files f where f.id = file and (f.created_at < now() - interval '1 day' or exists (select 1 from public.messages m where m.file_id = f.id))) $$;
create function public.unused_files() returns setof uuid language sql stable security definer set search_path = '' as $$
  select f.id from public.chat_files f where app.me() is not null and app.is_unused(f.id) limit 100 $$;
create function public.forget_files(files uuid[]) returns void language sql security definer set search_path = '' as $$
  delete from public.chat_files f where app.me() is not null and f.id = any (files) and app.is_unused(f.id) $$;

-- As in 0011, and names a photo or voice message.
create or replace function public.my_chats() returns table (trip_id uuid, unread int, last_at timestamptz, last_body text, last_deleted boolean, last_sender uuid, last_name text) language sql stable security definer set search_path = '' as $$
  with mine as (
    select t.id, t.created_at as since from public.trips t where t.owner_id = app.me() and t.deleted_at is null
      and (exists (select 1 from public.trip_members m where m.trip_id = t.id) or exists (select 1 from public.messages x where x.trip_id = t.id))
    union all select t.id, m.joined_at from public.trip_members m join public.trips t on t.id = m.trip_id where m.user_id = app.me() and t.deleted_at is null)
  select mine.id, new.n, last.created_at, case f.kind when 'photo' then 'Photo' when 'voice' then 'Voice message' else left(last.body, 200) end, last.deleted_at is not null, last.sender_id, p.display_name
  from mine left join public.trip_reads r on r.trip_id = mine.id and r.user_id = app.me()
  cross join lateral (select count(*)::int as n from (select 1 from public.messages x where x.trip_id = mine.id and x.created_at > coalesce(r.read_at, mine.since) and x.sender_id <> app.me() and x.deleted_at is null limit 100) x) new
  left join lateral (select * from public.messages x where x.trip_id = mine.id order by x.created_at desc limit 1) last on true
  left join public.chat_files f on f.id = last.file_id
  left join public.user_profiles p on p.user_id = last.sender_id $$;

revoke execute on function app.is_unused(uuid), public.new_file(uuid, uuid, jsonb), public.open_files(uuid[], boolean), public.unused_files(), public.forget_files(uuid[]) from public;
grant execute on function public.new_file(uuid, uuid, jsonb), public.open_files(uuid[], boolean), public.unused_files(), public.forget_files(uuid[]) to authenticated;
revoke execute on function app.my_file(uuid, uuid) from public;
grant execute on function app.my_file(uuid, uuid) to authenticated;
