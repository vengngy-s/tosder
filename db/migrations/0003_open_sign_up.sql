-- People can use Tosder straight after signing up, without confirming their email.
-- An address is therefore NOT proof of identity. Anything that trusts one, such as
-- email invitations, must check neon_auth."user"."emailVerified" itself.
create or replace function public.start_session() returns public.user_profiles language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); person record; result public.user_profiles;
begin
  if me is null then raise exception 'Please sign in first.' using errcode = 'insufficient_privilege'; end if;
  select name, email, image into person from neon_auth."user" where id = me;
  if not found then raise exception 'Please sign in first.' using errcode = 'insufficient_privilege'; end if;
  insert into public.users (id) values (me) on conflict do nothing;
  insert into public.user_profiles (user_id, display_name, avatar_url) values (me, left(coalesce(nullif(trim(person.name), ''), split_part(person.email, '@', 1)), 80), person.image) on conflict do nothing;
  insert into public.user_preferences (user_id) values (me) on conflict do nothing;
  select * into result from public.user_profiles where user_id = me;
  return result;
end $$;
