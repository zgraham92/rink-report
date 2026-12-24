-- Skate Scout: phone alerts when a saved rink closes or gets a City notice.
-- Run in the Supabase SQL Editor, then deploy the "closure-alerts" function (supabase/functions/closure-alerts).
-- It is safe to run again.
--
-- Alerts are off until someone turns them on. Each phone that does gets one row: the address its browser gives for
-- notifications, the two keys that lock the message so only that phone can read it, and its saved rinks. There is no
-- account, name or location on it. The row goes when alerts are turned off, when the phone's address stops working,
-- or after a year without opening the app.

create table if not exists public.closure_alert_phones (
  -- Only the browsers' own notification services, so the function can't be pointed at any other site.
  endpoint text primary key check (length(endpoint) <= 1000 and endpoint ~
    '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)/'),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  rinks text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists closure_alert_phones_rinks on public.closure_alert_phones using gin (rinks);

-- What the City's list said, so each closure or notice is sent once. words is '' for a closure: a closed rink
-- whose reason changes is still closed. A notice with new words is a new notice.
create table if not exists public.closure_alert_seen (
  rink_id text not null,
  part text not null,
  words text not null,
  last_seen timestamptz not null,
  primary key (rink_id, part, words)
);

-- One row: the key pair that signs the alerts (made by the function the first time it runs) and the last list handled.
create table if not exists public.closure_alert_setup (
  id boolean primary key default true check (id),
  signing jsonb not null,
  last_copy timestamptz
);

-- No one reads or writes these directly: only through the functions below.
alter table public.closure_alert_phones enable row level security;
alter table public.closure_alert_seen enable row level security;
alter table public.closure_alert_setup enable row level security;
revoke all on public.closure_alert_phones, public.closure_alert_seen, public.closure_alert_setup from anon, authenticated;

-- Turns alerts on for a phone, or updates its saved rinks. No sign-in needed.
create or replace function public.set_closure_alerts(p_endpoint text, p_p256dh text, p_auth text, p_rinks text[])
returns void
language plpgsql security definer set search_path = '' as $$
declare
  list text[] := coalesce((select array_agg(distinct x) from unnest(p_rinks) x where x ~ '^[A-Za-z0-9_-]{1,20}$'), '{}');
begin
  if cardinality(list) > 200 then raise exception 'That is too many rinks.'; end if;
  update public.closure_alert_phones set p256dh = p_p256dh, auth = p_auth, rinks = list, updated_at = now()
    where endpoint = p_endpoint;
  if found then return; end if;
  -- A light guard against floods.
  if (select count(*) from public.closure_alert_phones where created_at > now() - interval '1 hour') >= 500 then
    raise exception 'Lots of people just turned alerts on. Please try again in an hour.';
  end if;
  insert into public.closure_alert_phones (endpoint, p256dh, auth, rinks) values (p_endpoint, p_p256dh, p_auth, list)
    on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, rinks = excluded.rinks, updated_at = now();
end;
$$;

create or replace function public.stop_closure_alerts(p_endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from public.closure_alert_phones where endpoint = p_endpoint;
$$;

-- The rest is only for the closure-alerts function.

-- Keeps the first key pair it is given and always returns that one: changing it would cut off every phone.
create or replace function public.closure_alert_signing(p_new jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_new is not null then
    insert into public.closure_alert_setup (signing) values (p_new) on conflict (id) do nothing;
  end if;
  return (select signing from public.closure_alert_setup);
end;
$$;

-- Takes the latest list of closures, works out what is new, and returns who to tell:
--   [{ endpoint, p256dh, auth, alerts: [{ id, part, closed, reason, note }] }]
-- It remembers the list as it goes, so calling it twice with the same list sends nothing the second time.
create or replace function public.claim_closure_alerts(p_generated timestamptz, p_closures jsonb, p_now timestamptz default now())
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  prev timestamptz;
  hr int := extract(hour from p_now at time zone 'America/Toronto');
  fresh jsonb;
begin
  -- The lock makes a second call wait, then find nothing left to send.
  select last_copy into prev from public.closure_alert_setup for update;
  if not found or p_generated is null or jsonb_typeof(p_closures) is distinct from 'array' then return '[]'; end if;
  -- Skip a list already handled, and an old one (the site falls back to an old copy when the City's page is down).
  if p_generated <= prev or p_generated < p_now - interval '2 hours' or p_generated > p_now + interval '10 minutes' then return '[]'; end if;
  -- No alerts from 10 p.m. to 7 a.m. Nothing is remembered either, so the first list after 7 catches up.
  if hr < 7 or hr >= 22 then return '[]'; end if;

  -- New means it wasn't on the last list and hasn't been on one in the past 3 hours (the City's list can flicker).
  with now_on as (
    select distinct on (c->>'id', c->>'part', w.words) c, c->>'id' as rink_id, coalesce(c->>'part', '') as part, w.words
    from jsonb_array_elements(p_closures) c
    cross join lateral (select case when (c->>'closed')::boolean then '' else concat_ws(' ', 'Notice:', c->>'reason', c->>'note') end as words) w
    where c->>'id' is not null
  )
  select coalesce(jsonb_agg(n.c), '[]') into fresh from now_on n
  where not exists (select 1 from public.closure_alert_seen s
    where s.rink_id = n.rink_id and s.part = n.part and s.words = n.words
      and (s.last_seen = prev or s.last_seen > p_generated - interval '3 hours'));

  insert into public.closure_alert_seen (rink_id, part, words, last_seen)
  select distinct c->>'id', coalesce(c->>'part', ''),
    case when (c->>'closed')::boolean then '' else concat_ws(' ', 'Notice:', c->>'reason', c->>'note') end, p_generated
  from jsonb_array_elements(p_closures) c where c->>'id' is not null
  on conflict (rink_id, part, words) do update set last_seen = excluded.last_seen;
  delete from public.closure_alert_seen where last_seen < p_generated - interval '7 days';
  delete from public.closure_alert_phones where updated_at < p_now - interval '365 days';
  -- There is only one row, but Supabase refuses an update with no "where" when the app or a function makes the call.
  update public.closure_alert_setup set last_copy = p_generated where id;

  -- The very first list only sets the starting point: those closures aren't news.
  if prev is null then return '[]'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('endpoint', q.endpoint, 'p256dh', q.p256dh, 'auth', q.auth, 'alerts', q.alerts))
    from (
      select p.endpoint, p.p256dh, p.auth, jsonb_agg(f order by (f->>'closed')::boolean desc, f->>'id') as alerts
      from public.closure_alert_phones p join jsonb_array_elements(fresh) f on f->>'id' = any (p.rinks)
      group by p.endpoint) q), '[]');
end;
$$;

revoke execute on function public.set_closure_alerts(text, text, text, text[]), public.stop_closure_alerts(text),
  public.closure_alert_signing(jsonb), public.claim_closure_alerts(timestamptz, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.set_closure_alerts(text, text, text, text[]), public.stop_closure_alerts(text) to anon, authenticated;
grant execute on function public.stop_closure_alerts(text), public.closure_alert_signing(jsonb),
  public.claim_closure_alerts(timestamptz, jsonb, timestamptz) to service_role;

-- Shows that everything is in place: expect tables = 3 and functions = 4.
select
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name like 'closure\_alert\_%') as tables,
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
    and proname in ('set_closure_alerts', 'stop_closure_alerts', 'closure_alert_signing', 'claim_closure_alerts')) as functions;
