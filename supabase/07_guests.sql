-- Rink Report: guests, and icebucks shown by people's names on reports and reviews.
-- Run this once in the Supabase SQL Editor, after 02_players_reports.sql and 04_reviews.sql. Running it again is safe.
--
-- Guests use Supabase's anonymous sign-in, so this also needs one switch in the dashboard:
-- Authentication > Sign In / Providers > "Allow anonymous sign-ins" turned on.
-- A guest gets a name like Guest48213, can send rink reports and write reviews, and never earns icebucks.

alter table public.players add column if not exists guest boolean not null default false;

-- ---------- Guards ----------
-- Real usernames can't start with "Guest". Guests can't rename themselves, pick a real username or earn icebucks.
create or replace function public.players_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if not new.guest then
      if exists (select 1 from auth.users u where u.id = new.user_id and u.is_anonymous) then
        raise exception 'Guests can''t pick a username. Sign in to get one.';
      end if;
      if lower(new.username) like 'guest%' then raise exception 'Usernames can''t start with "Guest". Try another.'; end if;
    else
      new.icebucks := 0;
    end if;
  else
    new.guest := old.guest;
    if old.guest then
      if new.username is distinct from old.username then raise exception 'Guests can''t pick a username. Sign in to get one.'; end if;
      if new.icebucks > old.icebucks then new.icebucks := old.icebucks; end if;
    elsif lower(new.username) like 'guest%' and lower(new.username) <> lower(old.username) then
      raise exception 'Usernames can''t start with "Guest". Try another.';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists players_guard on public.players;
create trigger players_guard before insert or update on public.players for each row execute function public.players_guard();

-- Guests' reports and reviews leave no icebucks history.
create or replace function public.ledger_skip_guests() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.players p where p.user_id = new.user_id and p.guest) then return null; end if;
  return new;
end;
$$;
drop trigger if exists ledger_skip_guests on public.ledger;
create trigger ledger_skip_guests before insert on public.ledger for each row execute function public.ledger_skip_guests();

-- ---------- Starting as a guest ----------
-- Called right after an anonymous sign-in. Gives the guest a name like Guest48213.
create or replace function public.start_guest() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  tries int := 0;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  if not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then raise exception 'Only guests can do that.'; end if;
  while not exists (select 1 from public.players where user_id = uid) loop
    tries := tries + 1;
    if tries > 20 then raise exception 'Guest mode couldn''t start. Try again.'; end if;
    begin
      insert into public.players (user_id, username, guest, icebucks)
        values (uid, 'Guest' || lpad(floor(random() * 100000)::int::text, 5, '0'), true, 0);
    exception when unique_violation then null;
    end;
  end loop;
  return public.my_player();
end;
$$;

-- Same as in 02_players_reports.sql, plus whether the person is a guest.
create or replace function public.my_player() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when p.user_id is null then jsonb_build_object('username', null, 'icebucks', 0, 'avatar', '{}'::jsonb,
      'owned', '[]'::jsonb, 'admin', (select public.is_admin()), 'guest', false)
    else jsonb_build_object('username', p.username, 'icebucks', p.icebucks, 'avatar', p.avatar, 'guest', p.guest,
      'owned', coalesce((select jsonb_agg(item_id order by item_id) from public.owned_items o where o.user_id = p.user_id), '[]'::jsonb),
      'admin', (select public.is_admin()),
      'earned_today', coalesce((select sum(amount) from public.ledger l where l.user_id = p.user_id and l.kind = 'report'
          and l.created_at >= public.toronto_day_start()), 0))
    end
  from (select (select auth.uid()) as uid) me
  left join public.players p on p.user_id = me.uid;
$$;

-- Same as in 04_reviews.sql, plus each writer's icebucks and whether they're a guest.
create or replace function public.rink_reviews(p_rink text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(row_to_json(q) order by q.updated_at desc), '[]'::jsonb) from (
    select r.id, r.stars, r.highlights, r.body, r.hidden, r.created_at, r.updated_at,
      p.username, p.avatar, p.icebucks, p.guest, (r.user_id = (select auth.uid())) as mine
    from public.reviews r join public.players p on p.user_id = r.user_id
    where r.rink_id = p_rink and (not r.hidden or r.user_id = (select auth.uid()) or (select public.is_admin()))
    order by r.updated_at desc limit 200) q;
$$;

revoke execute on function public.start_guest() from public, anon;
grant execute on function public.start_guest() to authenticated;
grant execute on function public.my_player() to authenticated;
grant execute on function public.rink_reviews(text) to anon, authenticated;

select 'Guests are set up. Now turn on "Allow anonymous sign-ins" under Authentication > Sign In / Providers.' as done;
