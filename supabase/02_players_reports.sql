-- Rink Report: usernames, avatars, icebucks, rink reports and photo review.
-- Run in the Supabase SQL Editor after setup.sql. It is safe to run again after it changes.
-- People never write to these tables directly: everything goes through the functions below,
-- which check who is signed in, keep icebucks honest and block bad words.

-- ---------- Settings you can change in the Table Editor ----------
create table if not exists public.rewards (
  action text primary key,
  value int not null check (value >= 0),
  about text not null default ''
);
insert into public.rewards (action, value, about) values
  ('welcome', 100, 'Icebucks for picking a username the first time'),
  ('quick_report', 5, 'Icebucks for any rink report'),
  ('note', 10, 'Extra icebucks for a note of 20 characters or more'),
  ('first_at_rink', 5, 'Extra icebucks for a person''s first report at a rink'),
  ('photo_approved', 15, 'Icebucks when a report photo is approved'),
  ('daily_cap', 60, 'Most icebucks one person can earn from reports in a day (approved photos not counted)'),
  ('report_gap_hours', 3, 'Hours before the same person can report the same rink again'),
  ('reports_per_day', 10, 'Most reports one person can send in a day'),
  ('flags_to_hide', 3, 'Reports flagged by this many people are hidden until you review them')
on conflict (action) do nothing;

-- Words that are not allowed in usernames or notes. Add more in the Table Editor.
-- kind 'anywhere': blocked even inside other words. kind 'word': blocked as a whole word in notes, and as a whole
-- part of a username. kind 'name': blocked anywhere in usernames, but only as a whole word in notes.
create table if not exists public.blocked_words (
  word text primary key check (word ~ '^[a-z]+$'),
  kind text not null default 'word' check (kind in ('anywhere', 'word', 'name'))
);
insert into public.blocked_words (word, kind) values
  ('fuck', 'anywhere'), ('fuk', 'anywhere'), ('shit', 'anywhere'), ('cunt', 'anywhere'), ('bitch', 'anywhere'),
  ('nigger', 'anywhere'), ('nigga', 'anywhere'), ('faggot', 'anywhere'), ('fagot', 'anywhere'), ('whore', 'anywhere'),
  ('slut', 'anywhere'), ('pussy', 'anywhere'), ('twat', 'anywhere'), ('wank', 'anywhere'), ('jizz', 'anywhere'),
  ('porn', 'anywhere'), ('motherf', 'anywhere'), ('asshole', 'anywhere'), ('arsehole', 'anywhere'), ('dildo', 'anywhere'),
  ('retard', 'anywhere'), ('nazi', 'anywhere'), ('hitler', 'anywhere'), ('kike', 'anywhere'), ('bastard', 'anywhere'),
  ('bollock', 'anywhere'), ('blowjob', 'anywhere'), ('handjob', 'anywhere'), ('cumshot', 'anywhere'), ('molest', 'anywhere'),
  ('dick', 'name'), ('cock', 'name'), ('penis', 'name'), ('vagina', 'name'), ('boob', 'name'), ('tits', 'name'),
  ('sexy', 'name'), ('horny', 'name'), ('nude', 'name'), ('naked', 'name'),
  ('ass', 'word'), ('arse', 'word'), ('cum', 'word'), ('rape', 'word'), ('raped', 'word'), ('rapist', 'word'),
  ('tit', 'word'), ('fag', 'word'), ('hoe', 'word'), ('piss', 'word'), ('crap', 'word'), ('spic', 'word'),
  ('chink', 'word'), ('tranny', 'word'), ('pedo', 'word'), ('kys', 'word'), ('kkk', 'word'), ('wtf', 'word'),
  ('stfu', 'word'), ('sex', 'word')
on conflict (word) do nothing;

-- ---------- Tables ----------
create table if not exists public.players (
  user_id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  avatar jsonb not null default '{}'::jsonb,
  icebucks int not null default 0 check (icebucks >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists players_username_lower on public.players (lower(username));

create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table if not exists public.shop_items (
  id text primary key,
  slot text not null,
  name text not null,
  price int not null check (price >= 0)
);

create table if not exists public.owned_items (
  user_id uuid not null references public.players (user_id) on delete cascade,
  item_id text not null references public.shop_items (id) on delete cascade,
  bought_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

-- Every icebucks change, so you can see where they came from.
create table if not exists public.ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.players (user_id) on delete cascade,
  amount int not null,
  kind text not null check (kind in ('welcome', 'report', 'photo', 'purchase', 'adjustment')),
  reason text not null default '',
  report_id bigint,
  created_at timestamptz not null default now()
);
create index if not exists ledger_user_time on public.ledger (user_id, created_at);

create table if not exists public.reports (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.players (user_id) on delete cascade,
  rink_id text not null check (length(rink_id) between 1 and 60),
  ice text check (ice in ('great', 'ok', 'rough', 'slushy')),
  crowd text check (crowd in ('quiet', 'busy', 'packed')),
  open_status text check (open_status in ('open', 'closed')),
  note text check (length(note) <= 500),
  photo_path text,
  photo_status text not null default 'none' check (photo_status in ('none', 'pending', 'approved', 'rejected')),
  hidden boolean not null default false,
  flags int not null default 0,
  reviewed boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists reports_rink_time on public.reports (rink_id, created_at desc);
create index if not exists reports_user_time on public.reports (user_id, created_at desc);
create index if not exists reports_pending on public.reports (photo_status) where photo_status = 'pending';

create table if not exists public.report_flags (
  report_id bigint not null references public.reports (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (report_id, user_id)
);

-- ---------- Who can read what ----------
alter table public.rewards enable row level security;
alter table public.blocked_words enable row level security;
alter table public.players enable row level security;
alter table public.admins enable row level security;
alter table public.shop_items enable row level security;
alter table public.owned_items enable row level security;
alter table public.ledger enable row level security;
alter table public.reports enable row level security;
alter table public.report_flags enable row level security;

revoke insert, update, delete, truncate on public.rewards, public.blocked_words, public.players, public.admins,
  public.shop_items, public.owned_items, public.ledger, public.reports, public.report_flags from anon, authenticated;
revoke select on public.blocked_words, public.admins, public.report_flags from anon, authenticated;
grant select on public.rewards, public.players, public.shop_items, public.reports to anon, authenticated;
grant select on public.owned_items, public.ledger to authenticated;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;

drop policy if exists "Anyone reads rewards" on public.rewards;
create policy "Anyone reads rewards" on public.rewards for select to anon, authenticated using (true);
drop policy if exists "Anyone reads the shop" on public.shop_items;
create policy "Anyone reads the shop" on public.shop_items for select to anon, authenticated using (true);
drop policy if exists "Anyone reads usernames and avatars" on public.players;
create policy "Anyone reads usernames and avatars" on public.players for select to anon, authenticated using (true);
drop policy if exists "Read own items" on public.owned_items;
create policy "Read own items" on public.owned_items for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Read own icebucks history" on public.ledger;
create policy "Read own icebucks history" on public.ledger for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Read visible reports" on public.reports;
create policy "Read visible reports" on public.reports for select to anon, authenticated
  using (not hidden or user_id = (select auth.uid()) or (select public.is_admin()));

-- ---------- Helpers ----------
create or replace function public.reward(p_action text) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select value from public.rewards where action = p_action), 0);
$$;

create or replace function public.toronto_day_start() returns timestamptz
language sql stable set search_path = '' as $$
  select (date_trunc('day', now() at time zone 'America/Toronto')) at time zone 'America/Toronto';
$$;

-- True when the text has no blocked words. strict = true checks a username.
create or replace function public.is_clean(t text, strict boolean default false) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  norm text := translate(lower(coalesce(t, '')), '0134578@$!|', 'oieastbasii');
  parts text[];
  toks text[] := '{}';
  run text := '';
  p text;
  squashed text;
begin
  -- Split into words. Runs of single letters ("f u c k") are joined back into one word.
  parts := regexp_split_to_array(trim(regexp_replace(norm, '[^a-z]+', ' ', 'g')), ' ');
  foreach p in array parts loop
    if length(p) = 1 then run := run || p;
    else
      if length(run) > 0 then toks := toks || run; run := ''; end if;
      if length(p) > 0 then toks := toks || p; end if;
    end if;
  end loop;
  if length(run) > 0 then toks := toks || run; end if;
  if strict then
    squashed := regexp_replace(norm, '[^a-z]', '', 'g');
    return not exists (
      select 1 from public.blocked_words b
      where (b.kind in ('anywhere', 'name') and (position(b.word in squashed) > 0
              or position(regexp_replace(b.word, '(.)\1+', '\1', 'g') in regexp_replace(squashed, '(.)\1+', '\1', 'g')) > 0))
         or (b.kind = 'word' and exists (select 1 from unnest(toks) x where x = b.word or x = b.word || 's'))
    );
  end if;
  return not exists (
    select 1 from public.blocked_words b, unnest(toks) x
    where (b.kind = 'anywhere' and (position(b.word in x) > 0
            or position(regexp_replace(b.word, '(.)\1+', '\1', 'g') in regexp_replace(x, '(.)\1+', '\1', 'g')) > 0))
       or (b.kind in ('word', 'name') and (x = b.word or x = b.word || 's'))
  );
end;
$$;

-- Everything the app needs about the signed-in person, in one go.
create or replace function public.my_player() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when p.user_id is null then jsonb_build_object('username', null, 'icebucks', 0, 'avatar', '{}'::jsonb,
      'owned', '[]'::jsonb, 'admin', (select public.is_admin()))
    else jsonb_build_object('username', p.username, 'icebucks', p.icebucks, 'avatar', p.avatar,
      'owned', coalesce((select jsonb_agg(item_id order by item_id) from public.owned_items o where o.user_id = p.user_id), '[]'::jsonb),
      'admin', (select public.is_admin()),
      'earned_today', coalesce((select sum(amount) from public.ledger l where l.user_id = p.user_id and l.kind = 'report'
          and l.created_at >= public.toronto_day_start()), 0))
    end
  from (select (select auth.uid()) as uid) me
  left join public.players p on p.user_id = me.uid;
$$;

-- ---------- Username ----------
create or replace function public.set_username(p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  clean text := trim(coalesce(p_name, ''));
  bonus int;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  if clean !~ '^[A-Za-z0-9_.]{3,20}$' then
    raise exception 'Usernames are 3 to 20 letters or numbers. Dots and underscores are OK too.';
  end if;
  if not public.is_clean(clean, true) then raise exception 'That username isn''t allowed. Try another.'; end if;
  if exists (select 1 from public.players where lower(username) = lower(clean) and user_id <> uid) then
    raise exception 'That username is taken. Try another.';
  end if;
  if exists (select 1 from public.players where user_id = uid) then
    update public.players set username = clean, updated_at = now() where user_id = uid;
  else
    bonus := public.reward('welcome');
    insert into public.players (user_id, username, icebucks) values (uid, clean, bonus);
    if bonus > 0 then
      insert into public.ledger (user_id, amount, kind, reason) values (uid, bonus, 'welcome', 'Welcome bonus');
    end if;
  end if;
  return public.my_player();
exception when unique_violation then
  raise exception 'That username is taken. Try another.';
end;
$$;

-- ---------- Shop and avatar ----------
create or replace function public.buy_item(p_item text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  it public.shop_items;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  if not exists (select 1 from public.players where user_id = uid) then raise exception 'Pick a username first.'; end if;
  select * into it from public.shop_items where id = p_item;
  if not found then raise exception 'That item isn''t in the shop.'; end if;
  if it.price = 0 or exists (select 1 from public.owned_items where user_id = uid and item_id = it.id) then
    return public.my_player();
  end if;
  update public.players set icebucks = icebucks - it.price, updated_at = now() where user_id = uid and icebucks >= it.price;
  if not found then raise exception 'Not enough icebucks yet. Send a rink report to earn more.'; end if;
  insert into public.owned_items (user_id, item_id) values (uid, it.id);
  insert into public.ledger (user_id, amount, kind, reason) values (uid, -it.price, 'purchase', 'Bought ' || it.name);
  return public.my_player();
end;
$$;

-- Saves a look. Every item in it must be free or owned. Colours are small numbers; the number is 0 to 2 digits.
create or replace function public.set_avatar(p_avatar jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  res jsonb := '{}'::jsonb;
  k text;
  v text;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  if not exists (select 1 from public.players where user_id = uid) then raise exception 'Pick a username first.'; end if;
  if jsonb_typeof(p_avatar) <> 'object' then raise exception 'That look couldn''t be saved.'; end if;
  foreach k in array array['eyes', 'mouth', 'extra', 'hair', 'head', 'body', 'patch', 'item'] loop
    v := p_avatar ->> k;
    if v is null then continue; end if;
    if not exists (select 1 from public.shop_items s where s.id = v and s.slot = k
        and (s.price = 0 or exists (select 1 from public.owned_items o where o.user_id = uid and o.item_id = s.id))) then
      raise exception 'Buy that item before you wear it.';
    end if;
    res := res || jsonb_build_object(k, v);
  end loop;
  foreach k in array array['bg', 'skin', 'hairColor', 'color', 'jersey'] loop
    v := p_avatar ->> k;
    if v is null then continue; end if;
    if v !~ '^[0-9]{1,2}$' then raise exception 'That look couldn''t be saved.'; end if;
    res := res || jsonb_build_object(k, v::int);
  end loop;
  v := coalesce(p_avatar ->> 'number', '');
  if v !~ '^[0-9]{0,2}$' then raise exception 'Jersey numbers are 0 to 99.'; end if;
  res := res || jsonb_build_object('number', v);
  update public.players set avatar = res, updated_at = now() where user_id = uid;
  return public.my_player();
end;
$$;

-- ---------- Rink reports ----------
create or replace function public.submit_report(p_rink text, p_ice text default null, p_crowd text default null,
  p_open text default null, p_note text default null, p_photo text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  note text := nullif(trim(coalesce(p_note, '')), '');
  photo text := nullif(trim(coalesce(p_photo, '')), '');
  last_at timestamptz;
  n_today int;
  earned int;
  got_today int;
  rid bigint;
begin
  if uid is null then raise exception 'Sign in to send a rink report.'; end if;
  if not exists (select 1 from public.players where user_id = uid) then raise exception 'Pick a username first.'; end if;
  if p_rink is null or length(p_rink) not between 1 and 60 then raise exception 'Pick a rink first.'; end if;
  if p_ice is null and p_crowd is null and p_open is null and note is null and photo is null then
    raise exception 'Pick at least one thing to report.';
  end if;
  if note is not null and length(note) > 500 then raise exception 'Notes can be up to 500 characters.'; end if;
  if note is not null and not public.is_clean(note) then
    raise exception 'Please keep it friendly: your note has a word that isn''t allowed.';
  end if;
  if photo is not null and photo !~ ('^' || uid::text || '/[A-Za-z0-9_-]{1,64}\.jpg$') then
    raise exception 'The photo didn''t upload properly. Try again.';
  end if;

  select max(created_at) into last_at from public.reports where user_id = uid and rink_id = p_rink;
  if last_at is not null and last_at > now() - make_interval(hours => public.reward('report_gap_hours')) then
    raise exception 'You reported this rink a little while ago. You can report it again after %.',
      to_char((last_at + make_interval(hours => public.reward('report_gap_hours'))) at time zone 'America/Toronto', 'FMHH12:MI AM');
  end if;
  select count(*) into n_today from public.reports where user_id = uid and created_at >= public.toronto_day_start();
  if n_today >= public.reward('reports_per_day') then
    raise exception 'That''s the most reports for today. Thanks! Come back tomorrow.';
  end if;

  earned := public.reward('quick_report');
  if note is not null and length(note) >= 20 then earned := earned + public.reward('note'); end if;
  if last_at is null then earned := earned + public.reward('first_at_rink'); end if;
  select coalesce(sum(amount), 0) into got_today from public.ledger
    where user_id = uid and kind = 'report' and created_at >= public.toronto_day_start();
  earned := greatest(0, least(earned, public.reward('daily_cap') - got_today));

  insert into public.reports (user_id, rink_id, ice, crowd, open_status, note, photo_path, photo_status)
    values (uid, p_rink, p_ice, p_crowd, p_open, note, photo, case when photo is null then 'none' else 'pending' end)
    returning id into rid;
  if earned > 0 then
    update public.players set icebucks = icebucks + earned, updated_at = now() where user_id = uid;
    insert into public.ledger (user_id, amount, kind, reason, report_id) values (uid, earned, 'report', 'Rink report', rid);
  end if;
  return jsonb_build_object('id', rid, 'earned', earned, 'photo_pending', photo is not null, 'player', public.my_player());
exception when check_violation then
  raise exception 'Something in that report wasn''t right. Try again.';
end;
$$;

create or replace function public.delete_my_report(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.reports where id = p_id and user_id = auth.uid();
end;
$$;

create or replace function public.flag_report(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  n int;
begin
  if uid is null then raise exception 'Sign in to flag a report.'; end if;
  if exists (select 1 from public.reports where id = p_id and user_id = uid) then return; end if;
  insert into public.report_flags (report_id, user_id) values (p_id, uid) on conflict do nothing;
  if not found then return; end if;
  update public.reports set flags = flags + 1,
      hidden = hidden or (not reviewed and flags + 1 >= public.reward('flags_to_hide'))
    where id = p_id returning flags into n;
end;
$$;

-- ---------- Review (admins only) ----------
create or replace function public.review_queue() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Only the app owner can do that.'; end if;
  return coalesce((select jsonb_agg(row_to_json(q) order by q.created_at) from (
    select r.id, r.rink_id, r.ice, r.crowd, r.open_status, r.note, r.photo_path, r.photo_status, r.hidden, r.flags,
      r.reviewed, r.created_at, p.username
    from public.reports r join public.players p on p.user_id = r.user_id
    where r.photo_status = 'pending' or (r.flags > 0 and not r.reviewed)
    order by r.created_at limit 100) q), '[]'::jsonb);
end;
$$;

create or replace function public.review_photo(p_id bigint, p_approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  who uuid;
  bonus int := public.reward('photo_approved');
begin
  if not public.is_admin() then raise exception 'Only the app owner can do that.'; end if;
  update public.reports set photo_status = case when p_approve then 'approved' else 'rejected' end
    where id = p_id and photo_status = 'pending' returning user_id into who;
  if who is not null and p_approve and bonus > 0 then
    update public.players set icebucks = icebucks + bonus, updated_at = now() where user_id = who;
    insert into public.ledger (user_id, amount, kind, reason, report_id) values (who, bonus, 'photo', 'Photo approved', p_id);
  end if;
end;
$$;

create or replace function public.moderate_report(p_id bigint, p_hide boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Only the app owner can do that.'; end if;
  update public.reports set hidden = p_hide, reviewed = true where id = p_id;
end;
$$;

-- Only signed-in people can call the functions that change things.
revoke execute on function public.set_username(text), public.buy_item(text), public.set_avatar(jsonb),
  public.submit_report(text, text, text, text, text, text), public.delete_my_report(bigint), public.flag_report(bigint),
  public.review_queue(), public.review_photo(bigint, boolean), public.moderate_report(bigint, boolean),
  public.is_clean(text, boolean) from public, anon;
grant execute on function public.set_username(text), public.buy_item(text), public.set_avatar(jsonb),
  public.submit_report(text, text, text, text, text, text), public.delete_my_report(bigint), public.flag_report(bigint),
  public.review_queue(), public.review_photo(bigint, boolean), public.moderate_report(bigint, boolean),
  public.my_player() to authenticated;

-- ---------- Photos ----------
-- profile-photos: each person's own photo, only they can see it.
-- report-photos: photos on rink reports. Others see one only after you approve it.
-- If anything here fails, the rest of the setup still saves and the summary at the end names the problem.
drop table if exists pg_temp.setup_problems;
create temp table setup_problems (step text, error text);
do $photos$
begin
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
    ('profile-photos', 'profile-photos', false, 2097152, array['image/jpeg']),
    ('report-photos', 'report-photos', false, 2097152, array['image/jpeg'])
  on conflict (id) do nothing;

  drop policy if exists "Own profile photo: read" on storage.objects;
  create policy "Own profile photo: read" on storage.objects for select to authenticated
    using (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
  drop policy if exists "Own profile photo: add" on storage.objects;
  create policy "Own profile photo: add" on storage.objects for insert to authenticated
    with check (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
  drop policy if exists "Own profile photo: replace" on storage.objects;
  create policy "Own profile photo: replace" on storage.objects for update to authenticated
    using (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
  drop policy if exists "Own profile photo: remove" on storage.objects;
  create policy "Own profile photo: remove" on storage.objects for delete to authenticated
    using (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

  drop policy if exists "Report photos: add own" on storage.objects;
  create policy "Report photos: add own" on storage.objects for insert to authenticated
    with check (bucket_id = 'report-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
  drop policy if exists "Report photos: read approved, own, or as owner" on storage.objects;
  create policy "Report photos: read approved, own, or as owner" on storage.objects for select to anon, authenticated
    using (bucket_id = 'report-photos' and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (select public.is_admin())
      or exists (select 1 from public.reports r where r.photo_path = name and r.photo_status = 'approved' and not r.hidden)));
  drop policy if exists "Report photos: remove own or as owner" on storage.objects;
  create policy "Report photos: remove own or as owner" on storage.objects for delete to authenticated
    using (bucket_id = 'report-photos' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin())));
exception when others then
  insert into setup_problems values ('photo storage', sqlerrm);
end
$photos$;

-- ---------- Shop items (written by scripts/shop_sql.js from site/avatar.js: don't edit by hand) ----------
-- BEGIN SHOP ITEMS
insert into public.shop_items (id, slot, name, price) values
  ('eyes-dots', 'eyes', 'Classic', 0),
  ('eyes-happy', 'eyes', 'Happy', 0),
  ('eyes-wink', 'eyes', 'Wink', 15),
  ('eyes-sleepy', 'eyes', 'Sleepy', 15),
  ('eyes-lashes', 'eyes', 'Lashes', 15),
  ('eyes-focus', 'eyes', 'Game face', 20),
  ('mouth-smile', 'mouth', 'Smile', 0),
  ('mouth-grin', 'mouth', 'Big grin', 0),
  ('mouth-open', 'mouth', 'Cheering', 10),
  ('mouth-tongue', 'mouth', 'Silly', 15),
  ('mouth-guard', 'mouth', 'Mouthguard', 25),
  ('mouth-gap', 'mouth', 'Missing tooth', 35),
  ('extra-none', 'extra', 'None', 0),
  ('extra-freckles', 'extra', 'Freckles', 10),
  ('extra-bandage', 'extra', 'Bandage', 15),
  ('extra-glasses', 'extra', 'Glasses', 20),
  ('extra-eyeblack', 'extra', 'Eye black', 25),
  ('extra-shades', 'extra', 'Shades', 30),
  ('extra-stache', 'extra', 'Moustache', 30),
  ('extra-beard', 'extra', 'Playoff beard', 40),
  ('hair-short', 'hair', 'Short', 0),
  ('hair-buzz', 'hair', 'Buzz cut', 0),
  ('hair-none', 'hair', 'Bald', 0),
  ('hair-curly', 'hair', 'Curly', 15),
  ('hair-long', 'hair', 'Long', 15),
  ('hair-pony', 'hair', 'Ponytail', 20),
  ('hair-braids', 'hair', 'Braids', 25),
  ('hair-afro', 'hair', 'Afro', 25),
  ('hair-mohawk', 'hair', 'Mohawk', 35),
  ('hair-flow', 'hair', 'Hockey flow', 45),
  ('head-none', 'head', 'Nothing', 0),
  ('head-headband', 'head', 'Headband', 10),
  ('head-toque', 'head', 'Toque', 15),
  ('head-cap', 'head', 'Ball cap', 15),
  ('head-pompom', 'head', 'Pom-pom toque', 20),
  ('head-backcap', 'head', 'Backwards cap', 20),
  ('head-trapper', 'head', 'Trapper hat', 35),
  ('head-helmet', 'head', 'Helmet', 40),
  ('head-cage', 'head', 'Helmet and cage', 60),
  ('head-visor', 'head', 'Helmet and visor', 60),
  ('head-goalie', 'head', 'Goalie mask', 100),
  ('head-crown', 'head', 'Crown', 10000),
  ('body-tee', 'body', 'T-shirt', 0),
  ('body-hoodie', 'body', 'Hoodie', 20),
  ('body-plaid', 'body', 'Plaid shirt', 25),
  ('body-puffer', 'body', 'Puffer jacket', 30),
  ('body-jersey', 'body', 'Classic jersey', 50),
  ('body-yoke', 'body', 'Shoulder yoke jersey', 60),
  ('body-chest', 'body', 'Chest stripe jersey', 60),
  ('body-laceup', 'body', 'Lace-up jersey', 80),
  ('body-sash', 'body', 'Sash jersey', 80),
  ('patch-none', 'patch', 'No letter', 0),
  ('patch-a', 'patch', 'Assistant’s A', 50),
  ('patch-c', 'patch', 'Captain’s C', 75),
  ('item-none', 'item', 'Nothing', 0),
  ('item-puck', 'item', 'Puck', 10),
  ('item-bottle', 'item', 'Water bottle', 10),
  ('item-cocoa', 'item', 'Hot chocolate', 15),
  ('item-foam', 'item', 'Foam finger', 25),
  ('item-stick', 'item', 'Hockey stick', 30),
  ('item-glove', 'item', 'Hockey glove', 30),
  ('item-skates', 'item', 'Skates', 40),
  ('item-medal', 'item', 'Medal', 75),
  ('item-trophy', 'item', 'Big trophy', 200)
on conflict (id) do update set slot = excluded.slot, name = excluded.name, price = excluded.price;
delete from public.shop_items where id not in ('eyes-dots', 'eyes-happy', 'eyes-wink', 'eyes-sleepy', 'eyes-lashes', 'eyes-focus', 'mouth-smile', 'mouth-grin', 'mouth-open', 'mouth-tongue', 'mouth-guard', 'mouth-gap', 'extra-none', 'extra-freckles', 'extra-bandage', 'extra-glasses', 'extra-eyeblack', 'extra-shades', 'extra-stache', 'extra-beard', 'hair-short', 'hair-buzz', 'hair-none', 'hair-curly', 'hair-long', 'hair-pony', 'hair-braids', 'hair-afro', 'hair-mohawk', 'hair-flow', 'head-none', 'head-headband', 'head-toque', 'head-cap', 'head-pompom', 'head-backcap', 'head-trapper', 'head-helmet', 'head-cage', 'head-visor', 'head-goalie', 'head-crown', 'body-tee', 'body-hoodie', 'body-plaid', 'body-puffer', 'body-jersey', 'body-yoke', 'body-chest', 'body-laceup', 'body-sash', 'patch-none', 'patch-a', 'patch-c', 'item-none', 'item-puck', 'item-bottle', 'item-cocoa', 'item-foam', 'item-stick', 'item-glove', 'item-skates', 'item-medal', 'item-trophy');
-- END SHOP ITEMS

-- ---------- Summary: the result you see after Run ----------
-- Expected: shop_items 64, photo_buckets 2, photo_rules 7, problems none.
notify pgrst, 'reload schema';
select
  (select count(*) from public.shop_items) as shop_items,
  (select count(*) from storage.buckets where id in ('profile-photos', 'report-photos')) as photo_buckets,
  (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects'
     and (policyname like 'Own profile photo%' or policyname like 'Report photos%')) as photo_rules,
  coalesce((select string_agg(step || ': ' || error, ' | ') from setup_problems), 'none') as problems;
