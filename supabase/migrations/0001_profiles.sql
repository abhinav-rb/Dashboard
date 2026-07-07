-- 0001_profiles.sql
-- Foundation migration: the per-user `profiles` table + the security-first RLS
-- pattern every table in this app follows (deny-by-default, owner-only access).
--
-- DRAFT: authored in P0, applied in P2, and reviewed/hardened in the P9 security
-- pass. The full schema (habits, tasks, daily_records, points_ledger, etc.) is
-- added in subsequent migrations — see BUILD_PLAN.md §3.

create table if not exists public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  display_name  text,
  timezone      text        not null default 'UTC',   -- IANA tz drives the day-rollover (§6)
  seed_points   integer     not null default 3315,    -- lifetime seed (prototype default)
  lifetime_points integer   not null default 3315,    -- server-maintained; never client-written
  pos_streak    integer     not null default 0,
  neg_streak    integer     not null default 0,
  best_streak   integer     not null default 0,
  held_amount   numeric     not null default 0,        -- §8 Held Points bucket
  held_origin   date,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Deny-by-default: RLS on, then explicit owner-only policies.
alter table public.profiles enable row level security;

create policy "profiles_select_own"
  on public.profiles for select
  using (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Note: no INSERT policy for clients — rows are provisioned by the trigger below
-- (SECURITY DEFINER), so users can't fabricate a profile with, e.g., inflated points.

-- Auto-provision a profile row when a new auth user is created.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
