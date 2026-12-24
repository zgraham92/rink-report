-- Skate Scout: rink reviews (stars, highlights and a short write-up).
-- Run in the Supabase SQL Editor after 02_players_reports.sql. It is safe to run again.
-- Each person has one review per rink and can change or delete it. Writing a review of a rink for the
-- first time earns icebucks once (rewards row 'first_review'), even if it is later deleted and written again.
-- Bad words are blocked, anyone signed in can flag a review, and reviews flagged by several people
-- are hidden until an admin looks at them in the app's review screen.

-- ---------- Settings you can change in the Table Editor (table "rewards") ----------
insert into public.rewards (action, value, about) values
  ('first_review', 10, 'Icebucks for a person''s first review of a rink'),
  ('reviews_per_day', 5, 'Most new rink reviews one person can write in a day (changing a review doesn''t count)')
on conflict (action) do nothing;

-- Icebucks history: reviews are a new kind, and the rink is kept so each rink pays only once.
alter table public.ledger add column if not exists rink_id text;
alter table public.ledger drop constraint if exists ledger_kind_check;
alter table public.ledger add constraint ledger_kind_check
  check (kind in ('welcome', 'report', 'photo', 'purchase', 'adjustment', 'review'));

-- ---------- Tables ----------
create table if not exists public.reviews (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.players (user_id) on delete cascade,
  rink_id text not null check (length(rink_id) between 1 and 60),
  stars smallint not null check (stars between 1 and 5),
  highlights text[] not null default '{}',
  body text check (length(body) <= 600),
  hidden boolean not null default false,
  flags int not null default 0,
  reviewed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, rink_id)
);
create index if not exists reviews_rink on public.reviews (rink_id, updated_at desc);
create index if not exists reviews_user_time on public.reviews (user_id, created_at desc);

create table if not exists public.review_flags (
  review_id bigint not null references public.reviews (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (review_id, user_id)
);

-- No one reads or writes these tables directly: only through the functions below.
alter table public.reviews enable row level security;
alter table public.review_flags enable row level security;
revoke all on public.reviews, public.review_flags from anon, authenticated;

-- The highlights people can pick. The app shows these words for each key; keep the two lists the same.
create or replace function public.review_highlight_keys() returns text[]
language sql immutable set search_path = '' as $$
  select array['smooth', 'kids', 'shinny', 'staff', 'rooms', 'washrooms', 'parking', 'transit', 'quiet', 'busy'];
$$;

-- ---------- Reading ----------
-- Star counts for every rink: { "rink id": [number of reviews, average stars] }. Hidden reviews don't count.
create or replace function public.review_stats() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(s.rink_id, jsonb_build_array(s.n, s.avg)), '{}'::jsonb)
  from (select rink_id, count(*) as n, round(avg(stars)::numeric, 1) as avg
        from public.reviews where not hidden group by rink_id) s;
$$;

-- The reviews of one rink, newest first. People see their own review even when it is hidden; admins see all.
create or replace function public.rink_reviews(p_rink text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(row_to_json(q) order by q.updated_at desc), '[]'::jsonb) from (
    select r.id, r.stars, r.highlights, r.body, r.hidden, r.created_at, r.updated_at,
      p.username, p.avatar, (r.user_id = (select auth.uid())) as mine
    from public.reviews r join public.players p on p.user_id = r.user_id
    where r.rink_id = p_rink and (not r.hidden or r.user_id = (select auth.uid()) or (select public.is_admin()))
    order by r.updated_at desc limit 200) q;
$$;

-- ---------- Writing ----------
create or replace function public.submit_review(p_rink text, p_stars int, p_highlights text[] default '{}',
  p_body text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  txt text := nullif(btrim(coalesce(p_body, '')), '');
  tags text[];
  old public.reviews;
  n_today int;
  earned int := 0;
  rid bigint;
begin
  if uid is null then raise exception 'Sign in to write a review.'; end if;
  if not exists (select 1 from public.players where user_id = uid) then raise exception 'Pick a username first.'; end if;
  if p_rink is null or length(p_rink) not between 1 and 60 then raise exception 'Pick a rink first.'; end if;
  if p_stars is null or p_stars not between 1 and 5 then raise exception 'Pick 1 to 5 stars.'; end if;
  select coalesce(array_agg(distinct t order by t), '{}') into tags from unnest(coalesce(p_highlights, '{}')) t;
  if not tags <@ public.review_highlight_keys() then raise exception 'One of those highlights isn''t on the list.'; end if;
  if cardinality(tags) > 5 then raise exception 'Pick up to 5 highlights.'; end if;
  if txt is not null and length(txt) > 600 then raise exception 'Reviews can be up to 600 characters.'; end if;
  if txt is not null and not public.is_clean(txt) then
    raise exception 'Please keep it friendly: your review has a word that isn''t allowed.';
  end if;

  select * into old from public.reviews where user_id = uid and rink_id = p_rink;
  if found then
    -- A changed write-up goes back into the review screen if it was flagged before.
    update public.reviews set stars = p_stars, highlights = tags, body = txt, updated_at = now(),
        reviewed = reviewed and body is not distinct from txt
      where id = old.id returning id into rid;
  else
    select count(*) into n_today from public.reviews where user_id = uid and created_at >= public.toronto_day_start();
    if n_today >= public.reward('reviews_per_day') then
      raise exception 'That''s the most new reviews for today. Thanks! You can write more tomorrow.';
    end if;
    insert into public.reviews (user_id, rink_id, stars, highlights, body) values (uid, p_rink, p_stars, tags, txt)
      returning id into rid;
    if not exists (select 1 from public.ledger where user_id = uid and kind = 'review' and rink_id = p_rink) then
      earned := public.reward('first_review');
      if earned > 0 then
        update public.players set icebucks = icebucks + earned, updated_at = now() where user_id = uid;
        insert into public.ledger (user_id, amount, kind, reason, rink_id) values (uid, earned, 'review', 'Rink review', p_rink);
      end if;
    end if;
  end if;
  return jsonb_build_object('id', rid, 'earned', earned, 'updated', old.id is not null, 'player', public.my_player());
exception
  when check_violation then raise exception 'Something in that review wasn''t right. Try again.';
  when unique_violation then raise exception 'You already reviewed this rink. Refresh to change your review.';
end;
$$;

create or replace function public.delete_my_review(p_rink text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.reviews where user_id = auth.uid() and rink_id = p_rink;
end;
$$;

create or replace function public.flag_review(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in to flag a review.'; end if;
  if not exists (select 1 from public.reviews where id = p_id) then return; end if;
  if exists (select 1 from public.reviews where id = p_id and user_id = uid) then return; end if;
  insert into public.review_flags (review_id, user_id) values (p_id, uid) on conflict do nothing;
  if not found then return; end if;
  update public.reviews set flags = flags + 1,
      hidden = hidden or (not reviewed and flags + 1 >= public.reward('flags_to_hide'))
    where id = p_id;
end;
$$;

-- ---------- Review screen (admins only) ----------
create or replace function public.flagged_reviews() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Only the app owner can do that.'; end if;
  return coalesce((select jsonb_agg(row_to_json(q) order by q.updated_at) from (
    select r.id, r.rink_id, r.stars, r.highlights, r.body, r.hidden, r.flags, r.updated_at, p.username
    from public.reviews r join public.players p on p.user_id = r.user_id
    where r.flags > 0 and not r.reviewed
    order by r.updated_at limit 100) q), '[]'::jsonb);
end;
$$;

create or replace function public.moderate_review(p_id bigint, p_hide boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Only the app owner can do that.'; end if;
  update public.reviews set hidden = p_hide, reviewed = true where id = p_id;
end;
$$;

-- Anyone can read reviews; only signed-in people can write, flag or moderate.
revoke execute on function public.review_stats(), public.rink_reviews(text),
  public.submit_review(text, int, text[], text), public.delete_my_review(text), public.flag_review(bigint),
  public.flagged_reviews(), public.moderate_review(bigint, boolean) from public, anon;
grant execute on function public.review_stats(), public.rink_reviews(text) to anon, authenticated;
grant execute on function public.submit_review(text, int, text[], text), public.delete_my_review(text),
  public.flag_review(bigint), public.flagged_reviews(), public.moderate_review(bigint, boolean) to authenticated;

-- Shows that everything is in place: expect reviews_table = true, functions = 8, first_review = 10.
notify pgrst, 'reload schema';
select
  exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'reviews') as reviews_table,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('review_highlight_keys', 'review_stats', 'rink_reviews', 'submit_review',
      'delete_my_review', 'flag_review', 'flagged_reviews', 'moderate_review')) as functions,
  (select value from public.rewards where action = 'first_review') as first_review;
