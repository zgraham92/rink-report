-- Rink Report: the demo account for App Store and Google Play reviewers.
-- Run in the Supabase SQL Editor after 02, 04 and 08. It is safe to run again.
-- If you ever rerun 08_delete_account.sql, run this file again after it (both define delete_my_account).
--
-- The account itself is made by hand, so its password is never in this file or in the app:
-- Authentication > Users > Add user > Create new user, with the email reviewer@rinkreport.example, a long
-- password and "Auto Confirm User" ticked. The same email is DEMO_EMAIL in site/app.js.
--
-- Reviewers can send reports without being at a rink, so whatever this account posts stays hidden from
-- everyone else. Their photos skip the approval screen for the same reason: only they can see them.

create or replace function public.is_reviewer(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users where id = p_user and lower(email) = 'reviewer@rinkreport.example');
$$;
revoke execute on function public.is_reviewer(uuid) from public, anon, authenticated;

create or replace function public.hide_reviewer_posts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_reviewer(new.user_id) then
    new.hidden := true;
    -- Two steps, because reviews have no photo_status to look at.
    if tg_table_name = 'reports' then
      if new.photo_status = 'pending' then new.photo_status := 'approved'; end if;
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.hide_reviewer_posts() from public, anon, authenticated;

drop trigger if exists hide_reviewer_reports on public.reports;
create trigger hide_reviewer_reports before insert or update on public.reports
  for each row execute function public.hide_reviewer_posts();
drop trigger if exists hide_reviewer_reviews on public.reviews;
create trigger hide_reviewer_reviews before insert or update on public.reviews
  for each row execute function public.hide_reviewer_posts();

-- Same as in 08_delete_account.sql, except for the demo account: it is wiped clean but its sign-in stays, because
-- reviewers do try "Delete my account" and the next reviewer still has to get in. Say so in the review notes.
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
  if public.is_reviewer(uid) then
    delete from public.blocks where blocker = uid;
    delete from public.report_flags where user_id = uid;
    delete from public.review_flags where user_id = uid;
    delete from public.rink_profiles where user_id = uid;
    delete from public.players where user_id = uid; -- takes their items, icebucks, reports and reviews with it
    return;
  end if;
  delete from auth.users where id = uid;
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

select 'The reviewer account is set up.' as done,
  exists (select 1 from auth.users where lower(email) = 'reviewer@rinkreport.example') as account_made;
