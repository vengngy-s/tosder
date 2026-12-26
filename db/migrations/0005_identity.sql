-- Neon's auth.uid() has a fault: on a new connection, a first call from inside a function that sets
-- search_path returns null and erases the caller's identity for the rest of the request.
-- app.me() reads the same verified claim without it. Never call auth.uid() or auth.user_id().
create or replace function app.me() returns uuid language sql stable set search_path = '' as $$
  select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
do $$ declare f record; p record; begin
  for f in select oid from pg_proc where pronamespace in ('app'::regnamespace, 'public'::regnamespace) and prosrc like '%auth.uid()%' loop
    execute replace(pg_get_functiondef(f.oid), 'auth.uid()', 'app.me()');
  end loop;
  for p in select tablename, policyname, qual, with_check from pg_policies where schemaname = 'public' and concat(qual, with_check) like '%auth.uid()%' loop
    execute format('alter policy %I on public.%I', p.policyname, p.tablename)
      || coalesce(' using (' || replace(p.qual, 'auth.uid()', 'app.me()') || ')', '')
      || coalesce(' with check (' || replace(p.with_check, 'auth.uid()', 'app.me()') || ')', '');
  end loop;
end $$;
