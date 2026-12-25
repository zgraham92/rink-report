-- Skate Scout: block another person, so you stop seeing their rink reports and reviews.
-- The App Store and Google Play both ask for this in apps where people can post.
-- Run in the Supabase SQL Editor after 02, 04 and 07. It is safe to run again.
-- If you ever rerun 04_reviews.sql or 07_guests.sql, run this file again after it (all three define rink_reviews),
-- then 12_moderation.sql, which has the newest versions of rink_reviews and block_author.
--
-- Blocking is one-way and private: the blocked person isn't told and can still post. Only the person who
-- blocked them stops seeing their posts. Guests can block and be blocked too. Admins still see everything
-- in the app's review screen.

create table if not exists public.blocks (
  blocker uuid not null references auth.users (id) on delete cascade,
  blocked uuid not null references public.players (user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index if not exists blocks_blocked on public.blocks (blocked);

-- No one reads or writes this table directly: only through the functions below.
alter table public.blocks enable row level security;
revoke all on public.blocks from anon, authenticated;

-- The people the signed-in person has blocked, as a list of ids.
create or replace function public.blocked_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(blocked), '{}'::uuid[]) from public.blocks where blocker = (select auth.uid());
$$;

-- Blocks whoever wrote a report ('report') or a review ('review').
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
end;
$$;

create or replace function public.unblock_player(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.blocks where blocker = (select auth.uid()) and blocked = p_user;
$$;

-- For the "Blocked people" page in the profile panel, newest first.
create or replace function public.my_blocks() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.user_id, 'username', p.username, 'avatar', p.avatar, 'guest', p.guest)
      order by b.created_at desc), '[]'::jsonb)
  from public.blocks b join public.players p on p.user_id = b.blocked
  where b.blocker = (select auth.uid());
$$;

-- Reports: an extra rule on top of "Read visible reports" in 02_players_reports.sql, so rerunning that file keeps it.
drop policy if exists "Hide blocked people" on public.reports;
create policy "Hide blocked people" on public.reports as restrictive for select to anon, authenticated
  using (not (user_id = any ((select public.blocked_ids())::uuid[])));

-- Reviews: same as in 07_guests.sql, minus people you've blocked.
create or replace function public.rink_reviews(p_rink text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(row_to_json(q) order by q.updated_at desc), '[]'::jsonb) from (
    select r.id, r.stars, r.highlights, r.body, r.hidden, r.created_at, r.updated_at,
      p.username, p.avatar, p.icebucks, p.guest, (r.user_id = (select auth.uid())) as mine
    from public.reviews r join public.players p on p.user_id = r.user_id
    where r.rink_id = p_rink and (not r.hidden or r.user_id = (select auth.uid()) or (select public.is_admin()))
      and not (r.user_id = any ((select public.blocked_ids())::uuid[]))
    -- Your own review always comes along, even at a rink with 200 newer ones, so the app can offer "Edit your review".
    order by (r.user_id is not distinct from (select auth.uid())) desc, r.updated_at desc limit 200) q;
$$;

revoke execute on function public.block_author(text, bigint), public.unblock_player(uuid), public.my_blocks(),
  public.blocked_ids() from public, anon;
grant execute on function public.block_author(text, bigint), public.unblock_player(uuid), public.my_blocks() to authenticated;
-- The rule on reports runs this for everyone who reads them, signed in or not.
grant execute on function public.blocked_ids() to anon, authenticated;
grant execute on function public.rink_reviews(text) to anon, authenticated;

select 'Blocking is set up.' as done;
