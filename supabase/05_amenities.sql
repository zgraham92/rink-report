-- Rink Report: amenity fixes made by admins on a rink's page ("Edit amenities").
-- Run in the Supabase SQL Editor after 02_players_reports.sql. It is safe to run again.
-- The City's list of amenities comes from Open Data (scripts/build_data.py). This table holds, per rink,
-- the amenities an admin added that the City doesn't list, and the City ones an admin took away.
-- Everyone can read it (the app shows the fixed list to all visitors); only admins can change it.

create table if not exists public.rink_amenities (
  rink_id text primary key check (length(rink_id) between 1 and 20),
  added text[] not null default '{}',
  removed text[] not null default '{}',
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- Keys the app knows (AMEN in site/app.js): keep the two lists the same.
create or replace function public.amenity_keys() returns text[]
language sql immutable set search_path = '' as $$
  select array['washroom', 'change', 'house', 'parking', 'trail', 'proshop', 'rental', 'snack',
    'sharpen', 'lockers', 'lights', 'water', 'accessible', 'partacc']
$$;

alter table public.rink_amenities enable row level security;
revoke all on public.rink_amenities from anon, authenticated;
grant select (rink_id, added, removed, updated_at) on public.rink_amenities to anon, authenticated;
drop policy if exists "Anyone can read amenity fixes" on public.rink_amenities;
create policy "Anyone can read amenity fixes" on public.rink_amenities for select to anon, authenticated using (true);

-- Saves an admin's fix for one rink. Empty lists remove the fix, so the rink goes back to the City's list.
create or replace function public.set_rink_amenities(p_rink text, p_added text[], p_removed text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a text[] := coalesce((select array_agg(distinct k) from unnest(coalesce(p_added, '{}')) k), '{}');
  r text[] := coalesce((select array_agg(distinct k) from unnest(coalesce(p_removed, '{}')) k), '{}');
begin
  if not public.is_admin() then raise exception 'Only the app owner can do that.'; end if;
  if p_rink is null or length(btrim(p_rink)) = 0 or length(p_rink) > 20 then raise exception 'Unknown rink.'; end if;
  if not (a <@ public.amenity_keys() and r <@ public.amenity_keys()) then raise exception 'Unknown amenity.'; end if;
  if a && r then raise exception 'An amenity can''t be both added and removed.'; end if;
  if cardinality(a) = 0 and cardinality(r) = 0 then
    delete from public.rink_amenities where rink_id = p_rink;
  else
    insert into public.rink_amenities (rink_id, added, removed, updated_by, updated_at)
    values (p_rink, a, r, auth.uid(), now())
    on conflict (rink_id) do update set added = excluded.added, removed = excluded.removed,
      updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  end if;
end;
$$;

revoke execute on function public.set_rink_amenities(text, text[], text[]) from public, anon;
grant execute on function public.set_rink_amenities(text, text[], text[]) to authenticated;

-- Shows that everything is in place: expect amenities_table = true and save_function = true.
select
  exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'rink_amenities') as amenities_table,
  exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'set_rink_amenities') as save_function;
