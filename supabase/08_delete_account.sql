-- Rink Report: let people delete their own account from inside the app.
-- The App Store and Google Play both require this for apps where people can create an account.
-- Run this once in Supabase: SQL Editor > New query > paste this file > Run. Running it again is safe.
--
-- The app first removes the person's photos (profile and report photos) through Storage, because Supabase
-- doesn't let the database delete stored files. Then it calls delete_my_account(), which deletes the sign-in
-- account. Everything tied to it goes with it (see the "on delete cascade" links in the other files):
-- players, owned_items, ledger, reports, reviews, report and review flags, rink_profiles and admins.
-- Feedback messages, amenity fixes and events they wrote stay, with the person's id cleared.

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'You need to be signed in to delete your account.';
  end if;
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Check: this should show one row, delete_my_account.
select proname from pg_proc where proname = 'delete_my_account' and pronamespace = 'public'::regnamespace;
