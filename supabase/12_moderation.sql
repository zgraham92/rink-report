-- Skate Scout: what happens after someone flags or blocks. Apple and Google both ask for this in apps where people can post.
-- Run in the Supabase SQL Editor after 02, 04, 07 and 09. It is safe to run again.
-- If you ever rerun 04, 07 or 09, run this file again after it (they define rink_reviews and block_author too).
--
-- 1. A post you flag disappears for you straight away (for everyone after a few flags, as before).
-- 2. Blocking someone also flags the post you blocked them from, so it reaches the review screen.
-- 3. Admins can ban someone: their posts are hidden and they can't post again.
-- 4. The flag-alerts function (supabase/functions/flag-alerts) emails the owner about new flags and blocks.

-- ---------- 1. Your flagged posts ----------
create or replace function public.my_flagged(p_kind text) returns bigint[]
language sql stable security definer set search_path = '' as $$
  select case when p_kind = 'report'
    then (select coalesce(array_agg(report_id), '{}') from public.report_flags where user_id = (select auth.uid()))
    else (select coalesce(array_agg(review_id), '{}') from public.review_flags where user_id = (select auth.uid())) end;
$$;

drop policy if exists "Hide reports I flagged" on public.reports;
create policy "Hide reports I flagged" on public.reports as restrictive for select to anon, authenticated
  using (not (id = any ((select public.my_flagged('report'))::bigint[])));

-- Same as in 09_blocks.sql, minus reviews you've flagged.
create or replace function public.rink_reviews(p_rink text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(row_to_json(q) order by q.updated_at desc), '[]'::jsonb) from (
    select r.id, r.stars, r.highlights, r.body, r.hidden, r.created_at, r.updated_at,
      p.username, p.avatar, p.icebucks, p.guest, (r.user_id = (select auth.uid())) as mine
    from public.reviews r join public.players p on p.user_id = r.user_id
    where r.rink_id = p_rink and (not r.hidden or r.user_id = (select auth.uid()) or (select public.is_admin()))
      and not (r.user_id = any ((select public.blocked_ids())::uuid[]))
      and not (r.id = any ((select public.my_flagged('review'))::bigint[]))
    order by (r.user_id is not distinct from (select auth.uid())) desc, r.updated_at desc limit 200) q;
$$;

-- ---------- 2. Blocking also flags the post ----------
-- Same as in 09_blocks.sql, plus the flag.
-- shortcut: unblocking brings back everything except that one post, because its flag stays.
create or replace function public.block_author(p_kind text, p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  who uuid;
begin
  if uid is null then raise exception 'Sign in to block someone.'; end if;
  if p_kind = 'report' then select user_id into who from public.reports where id = p_id;
  elsif p_kind = 'review' then select user_id into who from public.reviews where id = p_id;
  end if;
  if who is null then raise exception 'That post is gone. Refresh and try again.'; end if;
  if who = uid then raise exception 'You can''t block yourself.'; end if;
  if (select count(*) from public.blocks where blocker = uid) >= 500 then
    raise exception 'You''ve blocked as many people as you can.';
  end if;
  insert into public.blocks (blocker, blocked) values (uid, who) on conflict do nothing;
  if p_kind = 'report' then perform public.flag_report(p_id); else perform public.flag_review(p_id); end if;
end;
$$;

-- ---------- 3. Banning ----------
-- To undo a ban, delete the person's row here in the Table Editor. Their old posts stay hidden.
-- shortcut: someone who deletes their account and signs up again gets a new account; keep a list of banned emails if that happens.
create table if not exists public.bans (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.bans enable row level security;
revoke all on public.bans from anon, authenticated;

create or replace function public.stop_banned_posts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Only the person's own changes: admins still have to be able to hide a banned person's posts.
  if new.user_id = auth.uid() and exists (select 1 from public.bans where user_id = new.user_id) then
    raise exception 'This account can''t post any more, because it broke the rules. Questions? Write to support@gappworks.ca.';
  end if;
  return new;
end;
$$;
revoke execute on function public.stop_banned_posts() from public, anon, authenticated;
drop trigger if exists stop_banned_reports on public.reports;
create trigger stop_banned_reports before insert or update on public.reports
  for each row execute function public.stop_banned_posts();
drop trigger if exists stop_banned_reviews on public.reviews;
create trigger stop_banned_reviews before insert or update on public.reviews
  for each row execute function public.stop_banned_posts();

-- Bans whoever wrote a report ('report') or a review ('review'), and hides everything they posted.
create or replace function public.ban_author(p_kind text, p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  who uuid;
begin
  if not public.is_admin() then raise exception 'Only the app owner can do that.'; end if;
  if p_kind = 'report' then select user_id into who from public.reports where id = p_id;
  elsif p_kind = 'review' then select user_id into who from public.reviews where id = p_id;
  end if;
  if who is null then raise exception 'That post is gone. Refresh and try again.'; end if;
  if exists (select 1 from public.admins where user_id = who) then raise exception 'You can''t ban an admin.'; end if;
  insert into public.bans (user_id) values (who) on conflict do nothing;
  update public.reports set hidden = true, reviewed = true,
      photo_status = case when photo_status = 'pending' then 'rejected' else photo_status end where user_id = who;
  update public.reviews set hidden = true, reviewed = true where user_id = who;
end;
$$;

-- ---------- 4. Emails about new flags ----------
alter table public.report_flags add column if not exists alerted boolean not null default false;
alter table public.review_flags add column if not exists alerted boolean not null default false;

-- How many posts have flags the owner hasn't been emailed about. With p_sent (the "at" from an earlier answer), first marks
-- the flags up to then as emailed. The last minute is left for next time, so a flag still being saved isn't missed.
create or replace function public.flag_alerts(p_sent timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  upto timestamptz := now() - interval '1 minute';
begin
  if p_sent is not null then
    update public.report_flags set alerted = true where not alerted and created_at <= p_sent;
    update public.review_flags set alerted = true where not alerted and created_at <= p_sent;
  end if;
  return jsonb_build_object('at', upto,
    'posts', (select count(distinct report_id) from public.report_flags where not alerted and created_at <= upto)
      + (select count(distinct review_id) from public.review_flags where not alerted and created_at <= upto));
end;
$$;

revoke execute on function public.my_flagged(text), public.block_author(text, bigint), public.ban_author(text, bigint),
  public.flag_alerts(timestamptz) from public, anon, authenticated;
-- The rule on reports runs this for everyone who reads them, signed in or not.
grant execute on function public.my_flagged(text) to anon, authenticated;
grant execute on function public.block_author(text, bigint), public.ban_author(text, bigint) to authenticated;
grant execute on function public.rink_reviews(text) to anon, authenticated;
grant execute on function public.flag_alerts(timestamptz) to service_role;

notify pgrst, 'reload schema';
select 'Flags, blocks and bans are set up.' as done;
