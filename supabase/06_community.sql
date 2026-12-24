-- Skate Scout: the Community tab (events posted by admins, and the icebucks leaderboard).
-- Run in the Supabase SQL Editor after 02_players_reports.sql and 04_reviews.sql. It is safe to run again.

-- ---------- Events ----------
-- Rink parties, lessons, city skating events and so on. Admins post them in the app (Community, "+ Add an event").
-- Everyone can read them, signed in or not; only admins can add, change or remove them.
create table if not exists public.events (
  id bigint generated always as identity primary key,
  title text not null check (length(title) between 3 and 80),
  rink_id text check (rink_id is null or length(rink_id) between 1 and 20),
  place text check (place is null or length(place) <= 80),
  starts_at timestamptz not null,
  ends_at timestamptz check (ends_at is null or ends_at > starts_at),
  details text check (details is null or length(details) <= 500),
  link text check (link is null or (link ~ '^https://\S+$' and length(link) <= 300)),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists events_start on public.events (starts_at);

alter table public.events enable row level security;
revoke all on public.events from anon, authenticated;
grant select (id, title, rink_id, place, starts_at, ends_at, details, link) on public.events to anon, authenticated;
-- Only events that haven't finished (no end time means three hours after the start) are shown.
drop policy if exists "Anyone can read events that haven't ended" on public.events;
create policy "Anyone can read events that haven't ended" on public.events for select to anon, authenticated
  using (coalesce(ends_at, starts_at + interval '3 hours') > now());

-- Adds an event (p_id null) or changes one. Day and times are Toronto time.
create or replace function public.save_event(p_id bigint, p_title text, p_rink text, p_place text, p_day date, p_start time,
  p_end time default null, p_details text default null, p_link text default null) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  s timestamptz;
  e timestamptz;
  t text := btrim(coalesce(p_title, ''));
  new_id bigint;
begin
  if not public.is_admin() then raise exception 'Only the app owner can do that.'; end if;
  if length(t) < 3 or length(t) > 80 then raise exception 'Give the event a name (3 to 80 characters).'; end if;
  if p_day is null or p_start is null then raise exception 'Pick the day and start time.'; end if;
  if p_end is not null and p_end <= p_start then raise exception 'The end time needs to be after the start.'; end if;
  if p_link is not null and p_link !~ '^https://\S+$' then raise exception 'Links need to start with https://'; end if;
  if not (public.is_clean(t) and public.is_clean(coalesce(p_details, '')) and public.is_clean(coalesce(p_place, ''))) then
    raise exception 'Please keep it clean.';
  end if;
  s := (p_day + p_start) at time zone 'America/Toronto';
  e := case when p_end is null then null else (p_day + p_end) at time zone 'America/Toronto' end;
  if p_id is null then
    insert into public.events (title, rink_id, place, starts_at, ends_at, details, link, created_by)
    values (t, nullif(p_rink, ''), nullif(btrim(coalesce(p_place, '')), ''), s, e, nullif(btrim(coalesce(p_details, '')), ''), nullif(p_link, ''), auth.uid())
    returning id into new_id;
  else
    update public.events set title = t, rink_id = nullif(p_rink, ''), place = nullif(btrim(coalesce(p_place, '')), ''),
      starts_at = s, ends_at = e, details = nullif(btrim(coalesce(p_details, '')), ''), link = nullif(p_link, ''), updated_at = now()
    where id = p_id returning id into new_id;
    if new_id is null then raise exception 'That event is gone.'; end if;
  end if;
  return new_id;
end;
$$;

create or replace function public.delete_event(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Only the app owner can do that.'; end if;
  delete from public.events where id = p_id;
end;
$$;

revoke execute on function public.save_event(bigint, text, text, text, date, time, time, text, text) from public, anon;
grant execute on function public.save_event(bigint, text, text, text, date, time, time, text, text) to authenticated;
revoke execute on function public.delete_event(bigint) from public, anon;
grant execute on function public.delete_event(bigint) to authenticated;

-- ---------- Leaderboard ----------
-- Top 10 skaters by icebucks earned from reports, photos and reviews: this week (since Monday, Toronto time) or all time.
-- Spending doesn't count against anyone, and welcome bonuses and admin adjustments don't count.
-- Returns { top: [{ rank, username, avatar, earned, reports, you }], me: { rank, username, avatar, earned, reports } or null }.
create or replace function public.leaderboard(p_period text default 'week') returns jsonb
language sql stable security definer set search_path = '' as $$
  with since as (
    select case when p_period = 'all' then '-infinity'::timestamptz
      else date_trunc('week', now() at time zone 'America/Toronto') at time zone 'America/Toronto' end as t
  ),
  earned as (
    select l.user_id, sum(l.amount)::int as earned
    from public.ledger l, since
    where l.amount > 0 and l.kind in ('report', 'photo', 'review') and l.created_at >= since.t
    group by l.user_id
  ),
  board as (
    select rank() over (order by e.earned desc, p.username) as rank, e.user_id, p.username, p.avatar, e.earned,
      (select count(*) from public.reports r, since where r.user_id = e.user_id and not r.hidden and r.created_at >= since.t)::int as reports
    from earned e join public.players p on p.user_id = e.user_id
  )
  select jsonb_build_object(
    'top', coalesce((select jsonb_agg(jsonb_build_object('rank', b.rank, 'username', b.username, 'avatar', b.avatar, 'earned', b.earned,
        'reports', b.reports, 'you', b.user_id = auth.uid()) order by b.rank) from (select * from board order by rank limit 10) b), '[]'::jsonb),
    'me', (select jsonb_build_object('rank', b.rank, 'username', b.username, 'avatar', b.avatar, 'earned', b.earned, 'reports', b.reports)
      from board b where b.user_id = auth.uid())
  )
$$;

revoke execute on function public.leaderboard(text) from public;
grant execute on function public.leaderboard(text) to anon, authenticated;

-- Shows that everything is in place: expect all three to be true.
select
  exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'events') as events_table,
  exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'save_event') as save_event,
  exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'leaderboard') as leaderboard;
