-- Rink Report: feedback and problem reports sent from the app's profile screen.
-- Run in the Supabase SQL Editor after 02_players_reports.sql. It is safe to run again.
-- Anyone can send a message, signed in or not. Only admins (rows in public.admins) can read them,
-- in the app's "Feedback inbox" or here in the Table Editor (table "feedback").

create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('idea', 'problem')),
  message text not null check (length(message) between 1 and 1000),
  screen text check (length(screen) <= 60),
  device text check (length(device) <= 200),
  user_id uuid references auth.users (id) on delete set null,
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists feedback_open on public.feedback (created_at desc) where not done;

-- No one reads or writes the table directly: only through the functions below.
alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;

create or replace function public.send_feedback(p_kind text, p_message text, p_screen text default null, p_device text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  msg text := btrim(coalesce(p_message, ''));
  who uuid := auth.uid();
begin
  if p_kind is null or p_kind not in ('idea', 'problem') then raise exception 'Choose feedback or a problem.'; end if;
  if length(msg) < 3 then raise exception 'Write a few words first.'; end if;
  if length(msg) > 1000 then raise exception 'Keep it under 1,000 characters.'; end if;
  -- A light guard against floods of messages.
  if (select count(*) from public.feedback where created_at > now() - interval '1 hour') >= 40 then
    raise exception 'Lots of messages just came in. Please try again in an hour.';
  end if;
  if who is not null and (select count(*) from public.feedback where user_id = who and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Thanks! You have sent a lot this hour. Please try again later.';
  end if;
  insert into public.feedback (kind, message, screen, device, user_id)
  values (p_kind, msg, left(btrim(p_screen), 60), left(btrim(p_device), 200), who);
end;
$$;

create or replace function public.feedback_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Only the app owner can do that.'; end if;
  return coalesce((select jsonb_agg(row_to_json(q) order by q.created_at desc) from (
    select f.id, f.kind, f.message, f.screen, f.device, f.created_at, p.username
    from public.feedback f left join public.players p on p.user_id = f.user_id
    where not f.done
    order by f.created_at desc limit 100) q), '[]'::jsonb);
end;
$$;

create or replace function public.feedback_done(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Only the app owner can do that.'; end if;
  update public.feedback set done = true where id = p_id;
end;
$$;

revoke execute on function public.send_feedback(text, text, text, text), public.feedback_list(), public.feedback_done(bigint) from public, anon;
grant execute on function public.send_feedback(text, text, text, text) to anon, authenticated;
grant execute on function public.feedback_list(), public.feedback_done(bigint) to authenticated;

-- Shows that everything is in place: expect feedback_table = true and functions = 3.
select
  exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'feedback') as feedback_table,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('send_feedback', 'feedback_list', 'feedback_done')) as functions;
