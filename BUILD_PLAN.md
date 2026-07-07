# Daily Dashboard — Production Build Plan

> **▶ Resuming in a new chat? Read [PROGRESS.md](PROGRESS.md) first** — it has the live
> build status (P0 + P1 done), how to run/verify, and what's next. This file is the plan.
>
> Status: Planning v1 · Building (P1 complete) · Last updated: 2026-07-06
> Companion to [PRD.md](PRD.md), [points-ranking-system.md](design_handoff_daily_dashboard/spec/points-ranking-system.md), and the [design handoff](design_handoff_daily_dashboard/README.md).
>
> This document is the bridge from the **design-reference prototype** to a **production, multi-user, cloud-backed application**. The prototype (`Daily Dashboard.dc.html` + `support.js`) is a look/behavior reference only — its markup and runtime are **not** shipped. We recreate the UI idiomatically and port the scoring engine faithfully.

---

## 0. Decisions locked (2026-07-06)

| Area | Decision |
|---|---|
| **Platform** | Next.js web app (desktop-first, responsive) on **Vercel** → wrapped as an installable **desktop app** → later a **paired iOS app** that reuses the same API + shared core logic. |
| **Backend** | **Supabase** — Postgres, Auth, Row-Level Security, Edge Functions, Storage, `pg_cron`. |
| **Auth** | Supabase Auth: **email/password + Google OAuth**, multi-user, full RLS isolation per user. |
| **Integrations** | Build **all three** now: Google Calendar, Canvas LMS, and **health via Apple Health / Google Health** (MyFitnessPal removed — no public API; its data comes through Apple/Google Health). |
| **AI assistant** | **Bring-your-own-key (BYOK), per user** — each user connects their own AI provider with their own API key/token (see §7.4). Build the AI tab UI + the BYOK key-management/proxy plumbing now; the assistant's prompt logic (plan/summarize/appraise) is deferred. |

### Resolved (2026-07-06)
- **Health:** MyFitnessPal is **removed** — health data comes through **Apple Health / Google Health** (plus manual entry). No standalone MFP connector.
- **Canvas:** go with what's simplest to ship — **personal access token + institution URL** for v1, upgradeable to per-institution OAuth later.
- **AI:** **BYOK** — users bring their own provider + key (§7.4).

### Open decisions still to confirm (flagged, with recommendations)

1. **Desktop shell** — recommended **Tauri v2** (Rust, tiny binaries, and Tauri v2 also targets iOS/Android, which lines up with the paired-iOS goal) vs. Electron. → *Tauri v2 unless you have an Electron reason.*
2. **iOS approach (Phase 3)** — Tauri v2 mobile (reuse the web UI) vs. native SwiftUI reading the same Supabase API. Deferred; the shared-core structure below keeps both open.
3. **Day-boundary / timezone** — when does "today" roll over and the streak/held-points settle? Recommended: store a per-user IANA timezone; rollover runs at the user's local midnight (see §6).

---

## 1. What the prototype is, and the gap to production

### 1.1 What it demonstrates (recreate faithfully)
A single "operative console" with a persistent top bar (logo, 3 connection dots, rank chip, streak) and a 6-tab strip that swaps the body: **HOME · WRITE · TRACK · HEALTH · AI · ACCOUNT**. Tactical/HUD aesthetic — dark, monospace, cyan/violet accents, circuit-board motifs, glow shadows, sharp corners. Full design tokens are in the [handoff README](design_handoff_daily_dashboard/README.md#design-tokens).

### 1.2 What it fakes (must become real)
The handoff is explicit that the prototype **scores only the current day** and **seeds all history from deterministic demo generators**. Production must replace:

| Prototype fakes it with… | Production replaces with… |
|---|---|
| `posStreakPrev` / `negStreakPrev` / `bestStreak` static seeds | Persisted streak state advanced by the nightly rollover (§6) |
| `completionFor(y,m,d)` pseudo-random heatmap | Real per-day completion from `daily_records` |
| `healthFor(y,m,d)` pseudo-random metrics | Real `health_metrics` rows (manual + integrations) |
| Held Points assumed, never carried | Persisted held-points bucket with §8 decay/expiry |
| Static AI transcript | BYOK assistant shell — user connects their own provider/key (§7.4); capability prompts deferred |
| Fixed "today" = `2026-06-30` | Real `now` in the user's timezone |
| In-memory state, lost on reload | Supabase persistence, per user, via RLS |

### 1.3 The one hard rule: scoring is server-authoritative
This is a gamified system where points map to visible rank. **The client may compute the score for instant display, but the server is the single source of truth** and recomputes every rank-point write from raw completions. We never accept a client-submitted point total. (Called out again in §8 Security.)

---

## 2. Architecture & tech stack

### 2.1 Stack
- **Frontend:** Next.js (App Router) · React · TypeScript · Tailwind CSS with CSS-variable design tokens mapped 1:1 from the handoff · client-side interactive state via TanStack Query (optimistic toggles so the dial animates instantly).
- **Backend:** Supabase — Postgres + RLS, Auth, Edge Functions (Deno), Storage, `pg_cron` for the rollover, Vault/pgsodium for integration token encryption.
- **AI (deferred):** a single server route boundary (`/api/assistant`) that today returns stubbed responses and later proxies the model. Keys server-side only.
- **Desktop:** Tauri v2 wrapper (recommended) building signed binaries in CI.
- **Hosting:** Vercel (web + API routes) · Supabase (data/auth/functions) · GitHub Actions (CI, desktop builds).

### 2.2 Monorepo layout (Turborepo + npm workspaces)
Sharing the scoring engine across web / desktop / future iOS is the whole reason for a monorepo.

```
/apps
  /web            Next.js app (the product)
  /desktop        Tauri v2 shell wrapping the web build
/packages
  /engine         Pure TS: scoring, ranking, held-points, progress — the ported Component logic (§4)
  /ui             Shared React components + design tokens (the HUD design system)
  /types          Shared types incl. Supabase-generated DB types
  /config         Tunable constants (deficit, pool, multiplier, decay) — no magic numbers
/supabase
  /migrations     SQL schema + RLS policies
  /functions      Edge Functions: nightly-rollover, gcal-sync, canvas-sync, health-sync, assistant
```

`@dashboard/engine` has **zero** framework/DB dependencies so it can be unit-tested in isolation and reused by any future client (including a native iOS port via the same rules).

---

## 3. Data model (Supabase Postgres)

All tables carry `user_id uuid references auth.users` and are protected by **RLS: `user_id = auth.uid()`** (deny-by-default). Derived score values are **never** stored except as a frozen daily snapshot for history.

| Table | Purpose / key columns |
|---|---|
| `profiles` | 1:1 with auth user. `timezone` (IANA), `seed_points` (lifetime seed), `lifetime_points` (server-maintained), `pos_streak`, `neg_streak`, `best_streak`, `held_points` bucket `{amount, origin_date, status}`. |
| `habits` | Recurring habit definitions: `name`, `position`, `active`. **Hard cap 5 active** (enforced in app + a DB constraint/trigger). |
| `habit_completions` | `(habit_id, date, done)` — the per-day toggle state. |
| `tasks` | Per-day one-off tasks: `date`, `name`, `tag`, `done`, optional `goal_id`. Unlimited count. |
| `schedule_items` | `date`, `start_min`, `end_min`, `title`, `tag`, `done`, optional `goal_id`, `source` (manual/gcal). |
| `goals` | Longer-term objectives; tasks/schedule link to them; `appraisal_points`, `status`. |
| `health_metrics` | `date`, `calories`, `protein`, `steps`, `sleep`, `carbs`, `fat`, `fiber`, per-metric `source` (manual/integration). Targets live in `config`/profile. |
| `journal_entries` | `date`, `time`, `title`, `mood`, `text`. Sensitive personal content — see §8. |
| `daily_records` | **The production-critical table the handoff demands.** One frozen row per completed day: `date`, `habits_done`, `tasks_done/planned`, `gate_open`, `net_score`, `mult`, `rank_delta`, `held_in`, `held_released`, streak snapshot. Feeds the TRACK heatmap + charts and makes streaks/held-points real. |
| `points_ledger` | Append-only audit log of every rank-point change: daily net×mult, goal appraisals, held releases — with reason + timestamp. Powers the "Rank Points Earned" chart and makes scoring auditable. |
| `connected_sources` | `provider` (google-calendar / canvas / google-health), `status` (connected/syncing/off), `last_sync`, **encrypted OAuth/PAT tokens** (Vault, never exposed to client). |
| `ai_credentials` | **BYOK** per user: `provider`, `model`, `base_url?`, **encrypted API key** (Vault), `status`, `last_verified_at`. Never returned to the client (§7.4). |
| `assistant_interactions` | (optional) log of AI actions for transparency; empty until AI capabilities ship. |

Today = live-computed from `habit_completions` + `tasks` for the current date. Past days = read frozen `daily_records`. This mirrors the prototype's "scoring runs on the current day only" behavior while making history real.

---

## 4. The scoring engine — `@dashboard/engine` (port §10 faithfully)

A pure, deterministic, fully unit-tested TS module. Every rule maps to the prototype's `Component` methods and to [points-ranking-system.md](design_handoff_daily_dashboard/spec/points-ranking-system.md) §10.

**Functions to port (1:1 with the prototype):**
- `RANKS` — the 8-rank ladder table (§10.1) verbatim.
- `mult(len)` = `min(2.5, 1 + 0.15 × (max(1, len) − 1))` (§10.3).
- `rankInfo(points)` — clamp ≥0, walk ranks, pick tier by `t2`/`t1`, in-tier %, `toNext`, pin `Him–I` at 6600 (§10.1).
- `score({habits, tasks, streakState, heldIn})` — habit pts, −100 deficit, gate = 5/5 habits, `perTask = 60/planned`, all-tasks +25 bonus, gate-closed points → `held`, `net`, streak length, `mult`, `change` (§10.2). Extended vs. the prototype to accept released held points into the current day *before* the multiplier (§8 of the spec).
- `computeProgress(habits, tasks)` = `round((habitFrac×0.5 + taskFrac×0.5)×100)` (§10.5).
- `rolloverDay(prevRecord, todayGateOpen)` — the §8 held-points state machine: gate opens next day → decay 50% and release; gate stays closed → expire, and today's own blocked points become the new bucket (grace resets, never stacks).

**All tunables live in `@dashboard/config`** (not magic numbers): `HABIT_POINTS=20`, `DAILY_DEFICIT=-100`, `TASK_POOL=60`, `ALL_TASKS_BONUS=25`, `MULT_STEP=0.15`, `MULT_CAP=2.5`, `HELD_DECAY=0.5`, `HELD_GRACE_DAYS=1`. The spec explicitly marks these "tunable" and flags a **loss/gain asymmetry** (−250 worst vs +212.5 best) — keeping them centralized lets us retune without touching logic.

**Tests = the spec's own worked examples.** The §6 worked-example table (perfect day day-1 = +85, day-11 = +212.5, habits-only = 0, 3/5 gate-closed = −52, 15th bad day = −250) and the §8 held-points example (85 → 42.5 on release, → 0 on expiry) become the engine's golden unit tests. The port is "done" when all of them pass.

---

## 5. UI recreation (idiomatic, from the design tokens)

Rebuild each tab as React components in `@dashboard/ui`, driven by the [design tokens](design_handoff_daily_dashboard/README.md#design-tokens) — not by copying prototype markup.

- **Design tokens → CSS variables + Tailwind theme:** the color table, Rajdhani/JetBrains Mono type scale, sharp corners (no radius), L-bracket corner accents, glow-not-shadow, and the motion specs (dial/bar cubic ease-out ~650ms, points count-up ~500ms, first-mount 0→value ~1300ms, ambient scanline/blink/data-sweep).
- **HOME:** rank banner, date strip + calendar dropdown, Day's Progress bar, 3-col grid (habits + tasks / dial + score ledger / schedule). *Do not reintroduce the removed "Rank Track" mini-graph or "Assistant · Online" shortcut.*
- **WRITE:** entry editor (title + body + mood chips + word count + SEND) writing to `journal_entries`; per-day list + cross-day history.
- **TRACK:** **real** 30-day completion heatmap (from `daily_records`, >90% green / 50–90% yellow / <50% red, today outlined cyan), completion % + rank-points area charts, per-habit consistency bars.
- **HEALTH:** date-browsable metrics vs targets, weekly steps, macros — from `health_metrics` (manual + integration), generic provider label.
- **AI:** chat transcript + input + quick actions (Plan my day / Summarize this week / Appraise a goal / Where am I slipping?) + a **"Connect your AI" (BYOK)** panel (§7.4). The UI and BYOK plumbing are built now; the assistant's capability prompts are deferred (proxy returns stubs).
- **ACCOUNT:** profile hero, Linked-apps modal (connect/disconnect the 6 sources), Scoring Model card, full 8-rank ladder with "YOU" badge, habit manager (add/rename/remove, cap 5).

Accessibility pass on the HUD theme (contrast on the dark palette, focus states, keyboard nav, reduced-motion honoring the many animations) is part of "done," not an afterthought.

---

## 6. The nightly rollover (the make-or-break production job)

The prototype never advances a day. Production needs a **scheduled job** (`pg_cron` + Edge Function) that settles each user's day at their **local midnight**:

1. **Freeze** the closing day into a `daily_records` row (net score, gate state, tasks done/planned).
2. **Advance streaks:** positive day (net > 0) increments `pos_streak`, resets `neg_streak` (and vice-versa; breakeven/0 counts as negative per §5). Update `best_streak`.
3. **Held points (§8 state machine):** if that day opened the gate → decay the prior bucket 50%, release it into the day's earnings *before* its multiplier, log to `points_ledger`; if the gate stayed closed → expire the prior bucket, and this day's own blocked task/bonus/appraisal points become the new bucket.
4. **Commit** the multiplied `rank_delta` to `lifetime_points`, floor at 0, recompute rank via `rankInfo`.

Runs **hourly**, processing only users whose local time just crossed midnight (needs `profiles.timezone`). Idempotent (safe to re-run; keyed on `(user_id, date)`) so a retry can't double-count. This is the component with the most subtle correctness risk — it gets its own integration tests.

---

## 7. Integrations (build all three)

Structured as **pluggable connectors** behind a common interface (`connect / disconnect / sync / status`) so new providers don't touch the core. Every connector: OAuth/token flow server-side, tokens **encrypted at rest** in Supabase Vault, **never** returned to the browser, sync runs in an Edge Function.

### 7.1 Google Calendar
OAuth 2.0 (PKCE) with `calendar.readonly`. Sync the day's events → `schedule_items` (marked `source=gcal`, non-destructive to manual items). Powers the schedule and, later, AI day-planning. Needs a Google Cloud project + consent screen.

### 7.2 Canvas LMS
Pull assignments/deadlines → `tasks` with due dates. v1 recommendation: **personal access token + institution base URL** (a form field), because full Canvas OAuth requires a developer key **per institution**. Upgrade to OAuth later. (PRD confirms "Canvas" = Canvas LMS.)

### 7.3 Health (Apple Health / Google Health — MyFitnessPal removed)
MyFitnessPal is dropped entirely. Health data (calories, protein, steps, sleep, macros) comes from **Apple Health** and **Google Health/Fit**, plus **manual entry** as the always-available baseline:
- **Google Health/Fit** — OAuth (PKCE) on web now; syncs steps, sleep, and nutrition where available.
- **Apple Health (HealthKit)** — device-only API, so it lands with the **iOS app** (Phase 3) and pushes into the same `health_metrics` table via the API.
- **Manual entry** — always available so the Health tab is fully usable with nothing connected.

The top-bar connection dots become **G-CAL / HEALTH / CANVAS** and the Account "Linked apps" modal drives off `connected_sources` state exactly as the prototype wires it — but backed by real auth status.

### 7.4 AI assistant — bring-your-own-key (BYOK), per user
The assistant is **user-provisioned**: each user plugs in **their own** AI provider and API key, and pays their own provider. No central model key, no shared billing. It's modeled as just another pluggable connector.

**How it works**
- In Account → "Connect your AI", the user picks a **provider** (Anthropic Claude · OpenAI · Google Gemini · or any **OpenAI-compatible endpoint** via a custom base URL for local/other models), pastes their **API key**, selects a **model**, and hits **Test** (a cheap ping that validates the key).
- The key is **encrypted at rest** (Supabase Vault / pgsodium), stored per user in `ai_credentials`, and **never** returned to the browser after entry (write-only from the client's perspective; status shows "connected", not the key).
- Every assistant call goes through a **server-side proxy** (Edge Function / route) that loads and decrypts the user's key server-side, calls their chosen provider, and streams the reply back. The key never enters the client bundle, network response, or logs.
- A thin **provider adapter** interface (`chat({ model, messages, stream })`) normalizes Anthropic / OpenAI / Gemini / OpenAI-compatible differences behind one call site.

**Scope now vs later:** build the **BYOK plumbing** (key capture + encrypted storage + test + proxy + adapters) and the **AI tab UI** now; the assistant's actual capability prompts (plan-my-day, summarize-week, appraise-goal, where-am-I-slipping) are **deferred** — the proxy returns a stubbed response until those are designed.

**Security (folds into the audit):** keys encrypted at rest, decrypted only server-side, redacted from all logs/errors, per-user rate limiting on the proxy, validation of provider/base-URL to prevent **SSRF** via arbitrary endpoints, and a clear delete path. `ai_credentials` is RLS-scoped to its owner.

---

## 8. Security (pre-audit checklist — we do the full audit at the end)

> **▶ Security is now its own living doc: [SECURITY.md](SECURITY.md)** — team rules,
> what's implemented, the audit results, and the pre-launch checklist. A first
> security pass (2026-07-07) landed rate limiting, input validation, CSP/headers,
> and DB hardening ahead of schedule; the full audit + external pen-test remain
> part of P9.

Building these in from the start so the closing audit is a verification, not a rescue:

- **RLS everywhere, deny-by-default.** Every table filtered to `auth.uid()`. Test with a second user that cross-tenant reads/writes fail.
- **Server-authoritative scoring.** Rank points are computed and written **only** server-side from raw completions. The client never submits a point total; any endpoint that could must recompute and ignore client-provided scores. (Prevents trivial score forgery in a gamified app.)
- **Secrets discipline.** Supabase `service_role`, Google/Canvas/Fitbit client secrets, and the future AI key are **server-only env vars** — never `NEXT_PUBLIC_*`, never in the bundle. Only the Supabase anon key (RLS-guarded) reaches the client.
- **OAuth token handling.** PKCE flows; refresh/access tokens encrypted at rest (Vault/pgsodium); all third-party calls server-side; tokens never serialized to the client.
- **Input validation.** Zod schemas on every Server Action / route; reject malformed dates, oversized journal text, out-of-range times.
- **Transport & headers.** HTTPS only, secure/httpOnly/SameSite cookies, a strict CSP (tightened for the inline-style-heavy HUD theme), HSTS.
- **Rate limiting** on sync + AI + auth endpoints; abuse/lockout protection on auth.
- **Sensitive data.** Journal entries + health metrics are personal; at minimum RLS + TLS + least-privilege, with app-layer encryption as a considered upgrade. Document a data-export/delete path (privacy hygiene).
- **Dependency & CI hygiene.** Lockfile, `npm audit`/Dependabot, no secrets in git, signed desktop builds.

---

## 9. Phased roadmap

| Phase | Deliverable |
|---|---|
| **P0 — Scaffold** | Monorepo (Turborepo/npm), Next.js + Tailwind + tokens, Supabase schema files, env/secret plumbing. |
| **P1 — Engine** | `@dashboard/engine` + `@dashboard/config`, ported from §10, **all spec worked examples passing** as tests. |
| **P2 — Auth + data** | Supabase Auth (email + Google), full schema + RLS, generated types, second-user isolation tests. |
| **P3 — HOME live** | Habits/tasks/dial/score-ledger/schedule wired to Supabase, optimistic UI, **server-authoritative** writes. |
| **P4 — Persistence** | `daily_records` + `points_ledger`, nightly rollover, real streaks + held-points, timezone handling. |
| **P5 — Remaining tabs** | WRITE, TRACK (real heatmap/charts), HEALTH (manual), ACCOUNT (ladder + habit mgr). |
| **P6 — Integrations** | Connector framework + Google Calendar + Canvas + first health provider. |
| **P7 — AI (BYOK)** | AI tab UI + "Connect your AI" key management + encrypted storage + server proxy/adapters (§7.4); capability prompts deferred. |
| **P8 — Desktop** | Tauri v2 packaging, signed builds in CI. |
| **P9 — Audit + launch** | *Partly front-loaded 2026-07-07 (rate limiting, validation, CSP/headers, DB grants — [SECURITY.md](SECURITY.md)).* Remaining: re-run full audit (5 lenses cut short), live-DB RLS red-team, durable rate-limit store, BYOK key crypto, a11y/perf, Vercel deploy. |

---

## 10. Immediate next steps

1. ~~Resolve health + Canvas decisions~~ — **done** (health = Apple/Google Health, MFP removed; Canvas = PAT + institution URL; AI = BYOK). Remaining open items are non-blocking (§0).
2. **In progress:** stand up **P0** — monorepo scaffold + Next.js + Tailwind + design tokens + Supabase schema files. **Local only** — nothing is deployed or pushed until the security pass.
3. Next: **P1** (the pure scoring engine) — needs no infra, is the product's core mechanic.

*Everything here recreates the design and ports the logic per the handoff's terms; the prototype's HTML/`support.js` are reference only and are not shipped.*
