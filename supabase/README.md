# Supabase — backend (local-first for now)

This folder holds the database schema as **migration files** and the local Supabase
config. In P0 nothing is applied — these are the authored foundation. The backend is
stood up in **P2** and hardened in the **P9 security pass**.

## Layout
- `config.toml` — local Supabase project config (auth providers, db version).
- `migrations/` — ordered SQL migrations. `0001_profiles.sql` establishes the
  per-user `profiles` table and the **deny-by-default RLS pattern** every table
  follows. The rest of the schema (BUILD_PLAN.md §3) is added here in P2.

## Running locally (P2, requires Docker)
```bash
# one-time
npm i -g supabase        # or: brew install supabase/tap/supabase
supabase start           # boots Postgres + Auth + Studio in Docker
supabase db reset        # applies migrations/ to the local DB
```
> Docker isn't available in the current scaffold environment, so the local stack
> hasn't been booted yet. The migrations are valid SQL, ready to apply in P2.

## Security posture (previewing the P9 audit)
- **RLS on every table**, owner-only (`auth.uid() = user_id`), deny-by-default.
- **Server-authoritative scoring** — `lifetime_points` / streaks are written only
  by server logic, never by the client (BUILD_PLAN.md §1.3, §8).
- **Secrets** (`service_role`, OAuth secrets, per-user encrypted tokens) never
  reach the browser; integration + BYOK-AI tokens are encrypted at rest.
