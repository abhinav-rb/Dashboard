-- 0002_core_schema.sql
-- Core per-user schema for Daily Dashboard (BUILD_PLAN.md §3).
--
-- Security model (deny-by-default RLS on every table):
--   * User-owned editable data (habits, tasks, schedule, health, journal, goals):
--     owner full CRUD via `auth.uid() = user_id`.
--   * Server-authoritative (daily_records, points_ledger): owner SELECT only.
--     Only server logic (service_role, which bypasses RLS) writes them — clients
--     can never forge rank points. (BUILD_PLAN §1.3, §8.)
--   * Secret-bearing (connected_sources, ai_credentials): owner SELECT/DELETE;
--     INSERT/UPDATE of encrypted tokens happen server-side only.
--
-- DRAFT: applied in P2, hardened in the P9 security pass.

create extension if not exists pgcrypto;

-- ---------- RLS helpers (dropped at the end) ----------
-- Idempotent: drop-then-create each policy so this migration can be safely re-run.
create or replace function public._owner_rls(t text)
returns void language plpgsql as $$
begin
  execute format('alter table public.%I enable row level security', t);
  execute format('drop policy if exists %I on public.%I', t || '_sel', t);
  execute format('create policy %I on public.%I for select using (auth.uid() = user_id)', t || '_sel', t);
  execute format('drop policy if exists %I on public.%I', t || '_ins', t);
  execute format('create policy %I on public.%I for insert with check (auth.uid() = user_id)', t || '_ins', t);
  execute format('drop policy if exists %I on public.%I', t || '_upd', t);
  execute format('create policy %I on public.%I for update using (auth.uid() = user_id) with check (auth.uid() = user_id)', t || '_upd', t);
  execute format('drop policy if exists %I on public.%I', t || '_del', t);
  execute format('create policy %I on public.%I for delete using (auth.uid() = user_id)', t || '_del', t);
end $$;

create or replace function public._owner_readonly_rls(t text)
returns void language plpgsql as $$
begin
  execute format('alter table public.%I enable row level security', t);
  execute format('drop policy if exists %I on public.%I', t || '_sel', t);
  execute format('create policy %I on public.%I for select using (auth.uid() = user_id)', t || '_sel', t);
end $$;

-- ---------- goals ----------
create table if not exists public.goals (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  title            text not null,
  description      text,
  status           text not null default 'active',   -- active | met | archived
  appraisal_points integer,                            -- awarded when met (AI, §7)
  created_at       timestamptz not null default now()
);
create index if not exists goals_user_idx on public.goals (user_id);

-- ---------- habits (hard cap of 5 active) ----------
create table if not exists public.habits (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  name       text not null,
  position   integer not null default 0,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists habits_user_idx on public.habits (user_id);

create or replace function public.enforce_habit_cap()
returns trigger language plpgsql as $$
begin
  if (select count(*) from public.habits where user_id = new.user_id and active) >= 5 then
    raise exception 'habit cap reached (max 5 active habits)';
  end if;
  return new;
end $$;

drop trigger if exists habits_cap on public.habits;
create trigger habits_cap
  before insert on public.habits
  for each row when (new.active)
  execute function public.enforce_habit_cap();

-- ---------- habit_completions (per-day toggle state) ----------
create table if not exists public.habit_completions (
  id       uuid primary key default gen_random_uuid(),
  user_id  uuid not null references auth.users (id) on delete cascade,
  habit_id uuid not null references public.habits (id) on delete cascade,
  date     date not null,
  done     boolean not null default false,
  unique (habit_id, date)
);
create index if not exists habit_completions_user_date_idx on public.habit_completions (user_id, date);

-- ---------- tasks (per-day, unlimited) ----------
create table if not exists public.tasks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  date       date not null,
  name       text not null,
  tag        text,
  done       boolean not null default false,
  goal_id    uuid references public.goals (id) on delete set null,
  position   integer not null default 0,
  source     text not null default 'manual',   -- manual | canvas
  created_at timestamptz not null default now()
);
create index if not exists tasks_user_date_idx on public.tasks (user_id, date);

-- ---------- schedule_items (minutes-from-midnight) ----------
create table if not exists public.schedule_items (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  date       date not null,
  start_min  integer not null,
  end_min    integer not null,
  title      text not null,
  tag        text,
  done       boolean not null default false,
  goal_id    uuid references public.goals (id) on delete set null,
  source     text not null default 'manual',   -- manual | google-calendar
  created_at timestamptz not null default now(),
  check (end_min > start_min)
);
create index if not exists schedule_items_user_date_idx on public.schedule_items (user_id, date);

-- ---------- health_metrics (manual + Apple/Google Health) ----------
create table if not exists public.health_metrics (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  date       date not null,
  calories   numeric,
  protein    numeric,
  steps      numeric,
  sleep      numeric,
  carbs      numeric,
  fat        numeric,
  fiber      numeric,
  source     text not null default 'manual',   -- manual | apple-health | google-health
  updated_at timestamptz not null default now(),
  unique (user_id, date)
);
create index if not exists health_metrics_user_date_idx on public.health_metrics (user_id, date);

-- ---------- journal_entries (multiple per day) ----------
create table if not exists public.journal_entries (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  date       date not null,
  time       text not null,
  title      text not null default 'Untitled entry',
  mood       text,
  text       text not null,
  created_at timestamptz not null default now()
);
create index if not exists journal_entries_user_date_idx on public.journal_entries (user_id, date);

-- ---------- daily_records (server-authoritative, frozen per day) ----------
create table if not exists public.daily_records (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  date           date not null,
  habits_done    integer not null default 0,
  habits_planned integer not null default 0,
  tasks_done     integer not null default 0,
  tasks_planned  integer not null default 0,
  gate_open      boolean not null default false,
  net_score      numeric not null default 0,
  mult           numeric not null default 1,
  rank_delta     numeric not null default 0,
  held_in        numeric not null default 0,
  held_released  numeric not null default 0,
  pos_streak     integer not null default 0,
  neg_streak     integer not null default 0,
  created_at     timestamptz not null default now(),
  unique (user_id, date)
);
create index if not exists daily_records_user_date_idx on public.daily_records (user_id, date);

-- ---------- points_ledger (server-authoritative, append-only) ----------
create table if not exists public.points_ledger (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  date       date not null,
  kind       text not null,   -- daily_net | goal_appraisal | held_release
  amount     numeric not null,
  reason     text,
  created_at timestamptz not null default now()
);
create index if not exists points_ledger_user_date_idx on public.points_ledger (user_id, date);

-- ---------- connected_sources (encrypted tokens; server-written) ----------
create table if not exists public.connected_sources (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  provider         text not null,   -- google-calendar | canvas | google-health | apple-health
  status           text not null default 'off',   -- off | connected | syncing | error
  last_sync        timestamptz,
  access_token_enc text,            -- encrypted server-side; never exposed to client
  refresh_token_enc text,
  meta             jsonb not null default '{}'::jsonb,   -- non-secret (e.g. canvas institution URL)
  updated_at       timestamptz not null default now(),
  unique (user_id, provider)
);
create index if not exists connected_sources_user_idx on public.connected_sources (user_id);

-- ---------- ai_credentials (BYOK; encrypted key; server-written) ----------
create table if not exists public.ai_credentials (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  provider         text not null,   -- anthropic | openai | gemini | openai-compatible
  model            text not null,
  base_url         text,
  api_key_enc      text,            -- encrypted server-side; never exposed to client
  status           text not null default 'unverified',   -- unverified | connected | error
  last_verified_at timestamptz,
  updated_at       timestamptz not null default now(),
  unique (user_id)
);

-- ---------- assistant_interactions (audit trail; empty until AI ships) ----------
create table if not exists public.assistant_interactions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  kind       text not null,
  payload    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists assistant_interactions_user_idx on public.assistant_interactions (user_id);

-- ---------- apply RLS ----------
select public._owner_rls('goals');
select public._owner_rls('habits');
select public._owner_rls('habit_completions');
select public._owner_rls('tasks');
select public._owner_rls('schedule_items');
select public._owner_rls('health_metrics');
select public._owner_rls('journal_entries');
select public._owner_rls('assistant_interactions');

-- server-authoritative: clients read only, never write
select public._owner_readonly_rls('daily_records');
select public._owner_readonly_rls('points_ledger');

-- secret-bearing: owner may read status/meta and disconnect; tokens written server-side.
-- NOTE(P9): encrypted columns will be isolated from the API (private schema or
-- column privileges) so `select *` can never leak them. Draft posture for now.
alter table public.connected_sources enable row level security;
drop policy if exists connected_sources_sel on public.connected_sources;
create policy connected_sources_sel on public.connected_sources for select using (auth.uid() = user_id);
drop policy if exists connected_sources_del on public.connected_sources;
create policy connected_sources_del on public.connected_sources for delete using (auth.uid() = user_id);

alter table public.ai_credentials enable row level security;
drop policy if exists ai_credentials_sel on public.ai_credentials;
create policy ai_credentials_sel on public.ai_credentials for select using (auth.uid() = user_id);
drop policy if exists ai_credentials_del on public.ai_credentials;
create policy ai_credentials_del on public.ai_credentials for delete using (auth.uid() = user_id);

-- ---------- clean up helpers ----------
drop function public._owner_rls(text);
drop function public._owner_readonly_rls(text);
