# Daily Dashboard — Build Progress & Resume Guide

> **Read this first when resuming in a new chat**, then [BUILD_PLAN.md](BUILD_PLAN.md) (the plan)
> and [the spec](design_handoff_daily_dashboard/spec/points-ranking-system.md) (§10 = as-built).
> Last updated: 2026-07-06.
>
> **▶ 2026-07-12: All remaining work to a finished V1 is now step-by-step in
> [V1_COMPLETION_PLAN.md](V1_COMPLETION_PLAN.md) — follow that document.**

---

## 0. Snapshot

| Phase | State |
|---|---|
| Repo + GitHub | ✅ private `abhinav-rb/Dashboard`; only the initial docs commit is pushed |
| P0 — Monorepo scaffold | ✅ done, typecheck + build + dev-server verified |
| **P1 — Engine + golden tests** | ✅ **done, 32 tests passing** — independently verified vs spec; 1 minor label bug found & fixed |
| **P2 — Auth + schema + RLS** | ✅ **VERIFIED on live cloud backend** (2026-07-07) — 13/13 tables applied, RLS isolation (6 checks) pass, `WITH CHECK`/server-authoritative confirmed, route protection (unauth `/`→`/login`, 307) confirmed, 61 unit tests + build green. Optional leftover: DB type gen (`supabase gen types`, needs CLI) |
| **Security** | ✅ pass 1 (rate limit, validation, CSP, DB grants) + **full audit run** (both rounds) — findings in [SECURITY.md](SECURITY.md) §9/§9b; round-2 fixes are the next hardening batch |
| **P3 — HOME live + Action Layer** | ✅ **complete + browser-verified** — habits, tasks, **schedule** (timeline CRUD), **calendar date-nav** (read-only past days), gate mechanic, live engine scoring, all persisted per-user through the server-authoritative Action Layer. Verified end-to-end (sign-in → toggle → gate opens → dial 47%→67% → score −40→+20). Animations in; responsive/polish deferred to the V1 polish pass. |
| **P4 — Persistence + rollover** | ✅ **complete + live-verified (12/12)** — `settleDay` engine (38 tests) + `settleDueDays` freezes each finished day into `daily_records`/`points_ledger`, advances streaks + §8 held points + lifetime points; idempotent, `CRON_SECRET`-protected `/api/cron/rollover` (Vercel hourly cron). Activates on Vercel deploy; runnable manually now. |
| **P5 — Remaining tabs** | ✅ prototype done — nav shell + WRITE (journal), TRACK (30-day heatmap from `daily_records`), HEALTH (manual entry vs targets), ACCOUNT (profile, 8-rank ladder, habit manager). Build green. |
| **P6 — Integrations** | 🟡 framework + **Canvas (PAT) connector with real sync** + Linked-Apps UI done. Google Calendar / Health = **OAuth setup required** (need your Google Cloud creds). |
| **P7 — AI (BYOK)** | ✅ prototype done — encrypted key storage (AES-GCM), connect/disconnect, `/api/assistant` proxy (model call **deferred/stub** per plan), chat UI + quick actions. |
| **P8 — Desktop (Tauri v2)** | 🟡 scaffolded (`apps/desktop/`: config + shell + build docs). **Not compiled** — needs the Rust/Tauri toolchain (see apps/desktop/README.md). |
| **P9 — Security hardening** | ✅ §9b batch fixed (SECURITY.md §9c): XFF keying, SSRF host-normalization + **runtime IP re-check** (anti-rebinding), bidi sanitize, JSON-depth cap, middleware fail-closed, migration `0005` (cross-tenant FK triggers, habit-cap lock, goals grant). 76 tests. **Remaining:** apply `0005` to live DB, rate-limit store → KV, re-run audit, rotate `service_role` key. |

**Everything is local. Nothing beyond the first commit is pushed** — per the user's "keep it local until the security pass."

---

## 1. Decisions locked (recap — a new chat won't have the Q&A history)

- **Platform:** Next.js web app on Vercel → wrapped as installable desktop (Tauri v2) → future paired iOS. Shared logic in the monorepo `@dashboard/engine`.
- **Backend:** Supabase (Postgres + RLS, Auth, Edge Functions, pg_cron, Vault).
- **Auth:** email/password + Google OAuth, multi-user, full RLS.
- **Integrations:** build all three — Google Calendar, Canvas LMS (**personal access token + institution URL** for v1), and **health via Apple Health / Google Health** (**MyFitnessPal removed** — no public API).
- **AI:** **BYOK** — each user brings their own provider + API key, encrypted server-side (BUILD_PLAN §7.4). Build UI + key plumbing; **defer** the capability prompts.
- **Security:** hardening/audit deferred to **after** the beta build (user's call). Still build sound structure (RLS, server-authoritative scoring, encrypted tokens) as we go.

### ⚠️ Scope items the user floated then RETRACTED — do NOT build unless re-requested
Mid-session the user described (a) desktop as a **first-class V1** deliverable and (b) an **agentic AI** that can do anything the user can (write to Google Calendar, etc.), then said: *"ignore what I said above and keep moving with the current plan."* **The current plan is BUILD_PLAN.md as written** (desktop = P8; AI = BYOK, capabilities deferred). BUILD_PLAN.md was intentionally **not** updated with those. Confirm with the user before acting on them.

---

## 2. What's built (file-by-file)

### Monorepo tooling (root)
- `package.json` — npm workspaces (`apps/*`, `packages/*`) + turbo scripts (`dev`/`build`/`lint`/`test`/`typecheck`). **npm workspaces, not pnpm** (corepack couldn't symlink pnpm in this sandbox; migrating later is trivial).
- `turbo.json`, `tsconfig.base.json` (strict, `noUncheckedIndexedAccess`), `.nvmrc` (22), `.env.example` (documents required env; **no central AI key** by design), `.gitignore` (ignores node_modules/.next/.turbo/.env*).

### `packages/config` — tunable constants (no magic numbers)
- `src/index.ts`: `SCORING` (habit=20, deficit=−100, pool=60, bonus=25, mult step 0.15/cap 2.5, held decay 0.5, grace 1), `RANKS` (8-rank ladder), `RANK_CEILING=6600`, `PROGRESS_WEIGHTS` (50/50), `HEALTH_TARGETS`, `MOTION`.

### `packages/types` — shared domain types
- `src/index.ts`: `Habit`, `Task`, `ScheduleItem`, `Mood`, `JournalEntry`, `HealthMetrics`, `StreakState`, `ScoreResult`, `RankInfo`, `HeldPoints`, `SourceKey` (MFP excluded), `ConnectedSource`, `AiProvider`, `AiCredentialStatus`.

### `packages/engine` — pure scoring core (the crown jewel)
- `src/rank.ts` — `mult(len)` (§5/§10.3), `rankInfo(points)` (§9/§10.1).
- `src/score.ts` — `score({habits,tasks,streak})` (§6/§10.2). **Note the flagged edge case in the comment:** gate opens only at `hDone >= 5` (MAX_HABITS), so a user with <5 habits can never open the gate — faithful to the prototype, but a product question.
- `src/progress.ts` — `computeProgress(habits,tasks)` (§10.5).
- `src/rollover.ts` — `rolloverDay(...)` — the **§8 held-points state machine** (net-new; the prototype fakes cross-day history). Gate reopens → decay 50% + release + consume; gate stays closed → expire + today's blocked points start a fresh bucket (1-day grace, never stacks).
- `src/index.ts` — re-exports engine + config + types.
- `src/__tests__/*.test.ts` — 31 vitest golden tests (see §4).

### `packages/ui` — design tokens
- `src/tokens.ts` — full HUD palette + fonts + `completionColor()` (heatmap thresholds). `src/index.ts` — `TABS` (the 6-tab model).

### `apps/web` — Next.js 15 + React 19 + Tailwind v4
- `app/globals.css` — tokens mapped into Tailwind v4 `@theme`.
- `app/layout.tsx` — Rajdhani + JetBrains Mono via Google Fonts `<link>` (runtime-loaded so the build needs no font network; **TODO(P5): migrate to next/font**).
- `app/page.tsx` — **static** HUD shell (top bar, 6-tab strip, habits placeholder, status panel). The **rank chip is computed live by `@dashboard/engine`'s `rankInfo(3315)`** → proves the engine + monorepo wiring end-to-end. Interactivity/real data = P2/P3.
- `next.config.ts` (`transpilePackages` for the workspace pkgs), `tsconfig.json` (Next auto-added `allowJs:true` — keep it), `postcss.config.mjs`.

### `supabase` — backend scaffold (files only; NOT applied)
- `config.toml` (email + Google auth), `migrations/0001_profiles.sql` (**profiles table + the deny-by-default RLS pattern** every table follows; auto-provision profile on signup via SECURITY DEFINER trigger; `lifetime_points`/streaks server-written only), `README.md`. **No Docker in this env → local Supabase stack not booted.** Full schema = P2.

### `.claude/launch.json` — preview config to run the web dev server (`npm run dev --workspace web`, port 3000).

### P2 (in progress) — auth foundation
- `supabase/migrations/0002_core_schema.sql` — **full schema**: goals, habits (+ 5-active-cap trigger), habit_completions, tasks, schedule_items, health_metrics, journal_entries, daily_records, points_ledger, connected_sources, ai_credentials, assistant_interactions. RLS owner-only everywhere; `daily_records`/`points_ledger` are **client-read-only** (server-authoritative writes only); the two secret tables (connected_sources, ai_credentials) expose no INSERT/UPDATE to clients. **Not yet applied** (needs Docker or a cloud project).
- `apps/web/lib/supabase/{client,server,middleware}.ts` + `apps/web/middleware.ts` — standard @supabase/ssr wiring (browser client, cookie-based server client, session-refresh middleware that **no-ops without env** so the app still renders locally). Typecheck + build green (middleware 90.9 kB). Benign build warning: `@supabase/supabase-js` `process.version` in the Edge Runtime (upstream, not executed).
- SDKs added to `apps/web`: `@supabase/supabase-js`, `@supabase/ssr`, `zod`, `server-only`.
- **Auth slice (new):** `lib/auth/schema.ts` (email/password zod + `safeNext` open-redirect guard), `lib/auth/actions.ts` (signIn/signUp/Google/signOut server actions — generic errors, no user enumeration), `app/auth/callback/route.ts` (code exchange, validated redirect), `app/login/` + `app/signup/` pages (HUD-themed). **Not yet wired to a live backend; no route protection yet** (deferred to avoid editing audited middleware mid-audit — do it next).
- **Security infra (new):** `lib/security/{rate-limit,validate,csp}.ts`, security headers in `next.config.ts`, nonce CSP in `middleware.ts`, DB migration `0003`. See SECURITY.md.

---

## 3. How to run & verify

```bash
npm install                       # installs everything (Node 22, npm 10)
npm run typecheck                 # tsc --noEmit across all 5 packages  → passes
npm run test                      # vitest (engine)                     → 31 passing
npm run build                     # next build                          → passes (static /)
npm run dev --workspace web       # dev server on :3000
```
**Preview gotcha (learned the hard way):** after starting the dev server, Next compiles on the *first request* (~10–30s). Poll for `HTTP 200` **before** screenshotting, and **never** run `next start`/`next build` against a directory with a live `next dev` (they share `.next/` and clobber each other). The session runs under `bypassPermissions`, so commands are not gated — a hung-looking `disclaimer` wrapper is just the launcher shim.

---

## 4. Test status + ⚠️ outstanding verification

**31/31 golden tests pass** (`packages/engine/src/__tests__/`), encoding the spec's own worked examples:
- `score.test.ts` (10): §6 examples → **+85 / +212.5 / 0 / −52 / −250** + gate/pool mechanics.
- `rank.test.ts` (7): tier boundaries, `3315 → DIVINE INTERVENTION R3-II`, 6600 cap, floor 0.
- `rollover.test.ts` (7): §8 **85→42.5** release, **85→0** expiry, no-stacking.
- `mult.test.ts` (3): §5 table + 2.5× cap + clamp. `progress.test.ts` (4): 50/50, **65%** default, empty-safe.

**Manual spec→expected cross-check (done by hand here, since the automated pass failed).** Net = habitPts − 100 + (taskEarned + bonus, if gate); change = net × mult(streakLen):
1. 5/5 habits=100, 4/4 tasks (perTask 60/4=15 → 60) + bonus 25 → net **85**; day-1 mult 1.0 → **+85**. ✓
2. same net 85; day-11 mult min(2.5, 1+0.15·10)=**2.5** → **+212.5**. ✓
3. 5/5 habits, 0/3 tasks → net **0**; net>0 false ⇒ negative day ⇒ **0**. ✓
4. 3/5 habits=60, gate closed (2/2 tasks ⇒ 85 **held**), net 60−100=**−40**; neg day-3 mult 1.30 → **−52**. ✓
5. 0/5 habits, 0 tasks → net **−100**; neg day-15 mult capped 2.5 → **−250**. ✓
6. Held: 85 → gate reopens → 85×0.5=**42.5** released; gate stays closed → **expires (0)**, today's blocked starts fresh. ✓
7. Rank: 3315 ∈ Rank3 [3000,4050], t2=3175/t1=3525 ⇒ 3175≤3315<3525 ⇒ **tier II**. ✓  6600 ⇒ **HIM-I / MAX**. ✓
8. Progress: 4/5=.8, 2/4=.5 ⇒ (.8·.5+.5·.5)·100 = **65**. ✓

**✅ Independent automated verification — DONE (2026-07-06 re-run).** 5 agents each re-derived the numbers from the spec text alone (to catch a shared misread between code and tests). Result: §5, §6, §8, §10.5 **MATCH** (high confidence); §9 flagged **one minor bug** — `rankInfo` returned `"TO RANK 0"` for HIM tier I in [5925, 6600) (a faithful port of a prototype bug; there is no Rank 0). **Fixed** → now `"TO MAX RANK"`, covered by a new test (**32 total**). Two non-defect notes also handled: `HELD_GRACE_DAYS` documented as structurally fixed at 1 (the constant was otherwise dead); the gate-open held-points invariant is documented in code.

---

## 5. Flagged notes to carry forward
- **Gate `>=5` edge case** (score.ts) — <5 habits ⇒ gate never opens. Product decision pending.
- **Scoring asymmetry** (spec §5) — worst day −250 vs best +212.5; tunable via `@dashboard/config`.
- **Held-points grace is exactly 1 day** — spec doesn't define `HELD_GRACE_DAYS>1`; `rolloverDay` implements the 1-day behavior only.
- **Fonts** via `<link>` for now, not `next/font` (P5).
- **2 moderate npm audit warnings** — defer to the P9 security pass.

---

## 6. Next steps (in order)
1. ~~Re-run the independent engine-vs-spec verification~~ ✅ done — bug fixed, **32 tests green**.
2. **Pick the P2 backend:** local Supabase stack (**needs Docker**) or a cloud Supabase project. Auth/RLS can't be *exercised* until one exists. Then `supabase db reset` to apply `0001`+`0002`, and `supabase gen types` for DB types.
3. ~~Finish + verify P2~~ ✅ **DONE** — auth flow, route protection, RLS all verified on the live cloud project (Supabase ref `damrqhtagaacygolqrly`). Optional: `supabase gen types` for typed queries (needs the CLI via brew/npx).
4. ~~P3 — HOME live~~ ✅ **DONE** (schedule + calendar date-nav + gate + live scoring, browser-verified). ⚠️ Apply migration **`0004`** in the Supabase SQL editor so real signups get the 5 seeded habits. Responsive/visual polish deferred to the V1 polish pass (per owner: prototype first, polish after P1–8 + hardening).
5. ~~P4 — persistence + nightly rollover~~ ✅ **DONE + live-verified** (`settleDay` engine, `settleDueDays`, cron route). ⚠️ To activate the schedule: deploy to Vercel (reads `vercel.json` cron) and set `CRON_SECRET` in Vercel env. Verify anytime: `ROLLOVER_URL=http://localhost:<port>/api/cron/rollover node --env-file=apps/web/.env.local scripts/verify-p4.mjs`.
6. ~~P5 (tabs) · P7 (AI BYOK)~~ ✅ prototype-done. **P6:** Canvas connector real; still need to **wire Google Calendar + Health OAuth** (a Google Cloud project + client id/secret). **P8:** build the Tauri desktop binary on a machine with Rust (see `apps/desktop/README.md`).
7. **P9 — security hardening (before beta):** SECURITY.md §9b batch (cross-tenant FK triggers, XFF keying, SSRF host-normalization + runtime IP re-check, redesign `0003` so ai_credentials/connected_sources are client-readable-yet-safe, bidi sanitize), rate-limit store → Upstash/KV, re-run the audit, **rotate the exposed `service_role` key**.
8. **Polish pass** (owner-deferred): animations/responsive/visual refinement, `next/font` self-hosting (tightens CSP, CBE-5).
9. ⚠️ Standing: apply migration **`0004`** in the SQL editor so real signups get seeded habits.

---

## 7. Git state
Local only. Working tree has the P0+P1 scaffold; the sole pushed commit is the original PRD/README. Large loose binaries (`IMG_7831.HEIC`, `Project documentation and design.zip`, `UI:Design inspiration/`) are intentionally left out of the code commits. Nothing is pushed to GitHub, by design.
