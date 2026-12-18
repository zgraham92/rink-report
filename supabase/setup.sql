-- Rink Report sign-in: run once in the Supabase SQL Editor.
-- One row per signed-in person, holding their profiles (names, ages, saved rinks, activities).
-- Row-level security means each person can only read and change their own row.

create table if not exists public.rink_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.rink_profiles enable row level security;

grant select, insert, update on public.rink_profiles to authenticated;

create policy "Read own profiles" on public.rink_profiles
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "Add own profiles" on public.rink_profiles
  for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "Change own profiles" on public.rink_profiles
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
