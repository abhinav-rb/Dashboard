# V1 Completion Plan — step-by-step guide for the next agents

> **Audience:** the next Claude/agent session picking this project up.
> **Goal:** take the current prototype-complete build to a **fully working, polished, deployed V1**.
> Written 2026-07-12 after a full repo + GitHub audit at commit `3900ada`.
>
> **Read order when starting fresh:**
> 1. This file (what's left, in order)
> 2. [PROGRESS.md](PROGRESS.md) (what's built, how it was verified)
> 3. [BUILD_PLAN.md](BUILD_PLAN.md) (the architecture + original plan)
> 4. [SECURITY.md](SECURITY.md) (rules you MUST follow while coding — especially §2 and §9c)
> 5. The spec: [points-ranking-system.md](design_handoff_daily_dashboard/spec/points-ranking-system.md) and the [design handoff README](design_handoff_daily_dashboard/README.md)

---

## 0. Where the project stands today

**Working and verified** (live Supabase cloud backend, browser-tested):

- Monorepo (npm workspaces + turbo): `apps/web` (Next.js 15 / React 19 / Tailwind v4), `apps/desktop` (Tauri v2 scaffold, not compiled), `packages/{engine,config,types,ui}`.
- **Engine** — scoring/rank/held-points/rollover, 38 golden tests, independently verified against the spec.
- **Auth** — email/password sign-in/up, route protection, RLS isolation verified (6/6 checks). Google OAuth *code* exists but the provider is not configured.
- **All 6 tabs** — HOME (fully live: habits/tasks/schedule/gate/dial/date-nav), WRITE, TRACK (partial — see Step 2), HEALTH (manual entry + weekly steps chart + date-nav), AI (BYOK connect + stub chat), ACCOUNT (profile, rank ladder, habit manager, Linked Apps).
- **Persistence** — `settleDay` rollover engine + `/api/cron/rollover` (hourly Vercel cron, `CRON_SECRET`-protected). Works when run manually; **not scheduled yet because nothing is deployed**.
- **Integrations framework** + a real **Canvas connector** (PAT + institution URL, encrypted at rest, SSRF-guarded sync).
- **Security** — two audit rounds done; §9b findings fixed in code + migration `0005` (see SECURITY.md §9c). 76 tests green. `npm run typecheck && npm run test && npm run build` all pass.

**Everything is pushed** — `origin/main` = local `main` = `3900ada`. Repo: `abhinav-rb/Dashboard` (private).

**The gaps** (each is a numbered step below):

| # | Gap | Type |
|---|-----|------|
| 1 | Live DB is behind the repo — migrations `0004`/`0005` not confirmed applied | infra |
| 2 | TRACK tab missing its 2 trend charts + per-habit consistency bars (handoff parity) | feature |
| 3 | AI assistant is a stub — no real model call, no key test-ping, no streaming, no capability prompts | feature |
| 4 | Google Calendar connector not built; Google OAuth sign-in not configured | feature + owner creds |
| 5 | ✅ **Google Health connector built** (2026-07-13) — steps/sleep + calories & macros (nutrition) via the Google Health API; needs owner to enable the API + a Fitbit/Pixel Watch (+ MyFitnessPal linked in Google Health for food). Manual entry stays open | done (owner setup pending) |
| 6 | ✅ **Polish pass done** (2026-07-13) — next/font self-hosting, responsive grids, keyboard focus rings, reduced-motion, aria-labels, calendar z-index | done |
| 7 | ✅ **Security finalization done** (2026-07-13) — durable Upstash rate-limit (w/ fallback), data export/delete, CI + client-import guard, re-audit (1 HIGH auth-limit bypass fixed). Owner still: rotate service_role key, create Upstash instance | done (owner infra pending) |
| 8 | Not deployed — Vercel deploy activates the nightly rollover cron | infra |
| 9 | Desktop app not compiled (needs Rust toolchain) + no CI | packaging |

---

## Rules that apply to EVERY step (non-negotiable)

1. **Scoring is server-authoritative.** Never accept a client-submitted point total. All writes to `daily_records` / `points_ledger` / `profiles.lifetime_points` happen server-side from raw completions.
2. **Any new outbound fetch (AI proxy, OAuth, sync) MUST use `lib/security/ssrf.ts::assertPublicUrl()` + `redirect: "error"`.** This is the anti-SSRF/anti-DNS-rebinding contract from the P9 pass.
3. **Secrets stay server-side.** No `NEXT_PUBLIC_*` for anything sensitive. User keys/tokens are AES-GCM-encrypted via `lib/crypto.ts` (`APP_ENCRYPTION_KEY`) before hitting the DB, and are never returned to the client.
4. **Zod-validate every Server Action / route input** via `lib/security/validate.ts` patterns; rate-limit anything abusable via `lib/security/rate-limit.ts`.
5. **Tunables live in `@dashboard/config`** — no magic numbers.
6. **Verify before claiming done.** Run `npm run typecheck && npm run test && npm run build`, and for UI work, verify in the browser preview against the live backend (`npm run dev --workspace web`, port 3000 — first request takes ~10–30 s to compile; poll for HTTP 200 before screenshotting).
7. **Do NOT build** the retracted scope items (first-class desktop V1, fully agentic AI) without re-confirming with the owner — see PROGRESS.md §1.
8. Update PROGRESS.md's snapshot table + this file's checkboxes when you finish a step. Commit locally with clear messages; push (repo is already synced to GitHub).

---

## Step 1 — Bring the live DB up to date  ⚠️ partly OWNER

**Why first:** everything else is verified against the live Supabase project (ref `damrqhtagaacygolqrly`), but migrations `0004` (seed default habits on signup) and `0005` (cross-tenant FK triggers, habit-cap lock, goals grant) may not be applied there. PROGRESS.md lists both as standing items.

- [ ] Check which migrations are applied. Easiest reliable check without the CLI: in the Supabase SQL editor run
      `select tgname from pg_trigger where tgname like '%owner%' or tgname like '%seed%';` — or just re-run `0004` and `0005`; **both are idempotent-safe to re-run** (they use `create or replace` / `drop … if exists` patterns — read them first to confirm before running).
- [ ] Apply [supabase/migrations/0004_seed_default_habits.sql](supabase/migrations/0004_seed_default_habits.sql) and [0005_p9_hardening.sql](supabase/migrations/0005_p9_hardening.sql) in the Supabase SQL editor (OWNER action — needs dashboard access, or an agent can do it if `SUPABASE_SERVICE_ROLE_KEY`+ CLI access is available). **→ Owner: Appendix guide B, part 1.**
- [ ] Re-run the RLS isolation test afterwards: `node --env-file=apps/web/.env.local scripts/rls-isolation.mjs` → expect 6/6 pass.
- [ ] Optional but recommended: generate DB types — `npx supabase gen types typescript --project-id damrqhtagaacygolqrly > packages/types/src/db.ts` and wire them into the Supabase clients (removes the untyped `.from()` calls).

**Done when:** both migrations applied, RLS test 6/6, a fresh signup gets 5 seeded habits.

---

## Step 2 — Finish the TRACK tab (handoff parity)

**What's missing** (handoff README §3: layout is *4 stat cards → heatmap → 2 trend charts → habit-consistency bars*; only the cards + heatmap exist):

- [ ] **Completion % area chart** (last 30 days) — from `daily_records` (`habits_done`, `tasks_done/planned` → same completion % the heatmap uses).
- [ ] **Rank Points Earned area chart** (last 30 days) — from `points_ledger` (sum per day of `rank_delta`).
- [ ] **Per-habit consistency bars** — for each active habit, % of the last 30 days completed (from `habit_completions`), with a 🔥 current-streak count per habit.
- [ ] **Shrink the heatmap (owner request, 2026-07-12):** once the charts + bars are added, the 30-day heatmap must get **far smaller** so the whole page stays glanceable. Today each cell is ~40 px+ with a date number and % label inside; compact it to small cells (roughly 14–18 px, color-only), drop the in-cell % text (keep it as a `title` tooltip / aria-label), and keep the cyan outline for today. The heatmap becomes one modest panel among four sections, not the dominant element.

**How:**
- Data: extend [apps/web/lib/data/track.ts](apps/web/lib/data/track.ts) (server-side; it already reads `daily_records`).
- Charts: inline SVG polylines/areas, per the handoff ("all iconography is CSS/SVG… chart polylines"). No chart library needed. Use tokens from `@dashboard/ui` (`color.cy`, `color.vi`, `color.grn`) and the existing panel/legend styling in [apps/web/app/track/page.tsx](apps/web/app/track/page.tsx) as the visual template. Read the prototype screenshots (`design_handoff_daily_dashboard/screenshots/03-track.png`) for the target look.
- Empty state: charts must render gracefully with 0–2 days of data (the rollover hasn't been running long). Show the same "populated by the nightly rollover" hint the heatmap uses.

**Done when:** TRACK matches the handoff layout, renders with sparse data, build + browser-verified.

---

## Step 3 — Make the AI assistant real (BYOK, still no agentic actions)

The plumbing exists (encrypted key storage, connect/disconnect UI, authenticated proxy at [apps/web/app/api/assistant/route.ts](apps/web/app/api/assistant/route.ts) — currently returns a hardcoded stub). Build, in order:

- [ ] **Provider adapters** — new `apps/web/lib/ai/adapters.ts` exposing one interface: `chat({ provider, model, apiKey, baseUrl?, messages, stream }) → stream/text`. Support: `anthropic` (Messages API), `openai` (Chat Completions), `gemini`, and `openai-compatible` (custom `baseUrl`). Keep it dependency-light (plain `fetch`); **every call goes through `assertPublicUrl()` with `redirect: "error"`** — this is mandatory for the custom-base-URL provider (SSRF).
- [ ] **Key test-ping on connect** — `connectAI` in [apps/web/lib/actions/ai.ts](apps/web/lib/actions/ai.ts) currently stores the key and stamps `last_verified_at` **without validating it**. Add a cheap real call (e.g. 1-token completion or a models-list request) before saving; store `status: "connected"` only on success, return a clear error otherwise.
- [ ] **Real proxy** — replace the stub in `/api/assistant`: decrypt the key server-side (`lib/crypto.ts::decryptSecret`), dispatch through the adapter, **stream** the reply (SSE / `ReadableStream`) to the client. Redact keys from all error paths/logs. Add per-user rate limiting (`rate-limit.ts` — e.g. 20 req/min) and keep the existing zod body validation.
- [ ] **Capability prompts** (the four quick actions in the AI tab): *Plan my day* (reads today's tasks + schedule), *Summarize this week* (reads last 7 `daily_records` + journal titles), *Where am I slipping?* (reads habit consistency), *Appraise a goal* (see note). Implement as server-side prompt builders that fetch the user's data (via the existing `lib/data/*` loaders), inject it into a system prompt, and call the adapter. **Read-only** — the assistant must NOT get write capabilities (that was explicitly retracted scope; see PROGRESS.md §1).
- [ ] **Goal appraisal caveat:** there is **no goals UI** in the app yet (the `goals` table exists, nothing writes to it). Either (a) stub "Appraise a goal" with a friendly "no goals yet" reply, or (b) ask the owner whether to build a minimal goals CRUD first. Don't silently invent a goals feature.
- [ ] Update AiConsole to render streamed replies and remove the "(Capability prompts are stubbed for now.)" copy.

**Done when:** a user can connect a real key (validated), chat with streaming replies, and the 4 quick actions return grounded answers using their real data. Verify with a real key end-to-end; confirm the key never appears in any response, log, or client bundle.

---

## Step 4 — Google Calendar connector + Google sign-in  ⚠️ needs OWNER credentials

**Blocked on the owner** creating a Google Cloud project → OAuth consent screen → OAuth client ID/secret (redirect URIs: `https://<ref>.supabase.co/auth/v1/callback` for sign-in, plus the app's own `/api/integrations/google/callback` for Calendar). Put them in `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` env (already templated in `.env.example`) and in Supabase Auth → Providers → Google for sign-in. **→ Owner: follow Appendix guide A (one Google Cloud setup covers sign-in + Calendar + Health).**

Then build (the framework is ready — mirror the Canvas connector shape):

- [ ] **OAuth flow (server-side, PKCE)** — routes `app/api/integrations/google/{start,callback}/route.ts`: request `calendar.readonly` scope only, encrypt access+refresh tokens with `lib/crypto.ts`, store in `connected_sources` (`provider: "google-calendar"`) via the admin client (the table is intentionally not client-writable). CSRF-protect with a `state` param. Note: `lib/actions/integrations.ts` already accepts `google-calendar` in its disconnect enum.
- [ ] **Sync** — `lib/integrations/gcal.ts`: fetch the selected day's events → upsert into `schedule_items` with `source: "gcal"`, non-destructive to manual items (match the Canvas sync pattern in [lib/actions/integrations.ts](apps/web/lib/actions/integrations.ts)). Handle token refresh; use `assertPublicUrl` even though the host is fixed (consistency + the redirect rule).
- [ ] **UI** — add a Google Calendar row to [LinkedApps.tsx](apps/web/app/account/LinkedApps.tsx) (currently Canvas-only) with CONNECT → OAuth redirect, status chip, SYNC NOW, DISCONNECT. Wire the top-bar G-CAL connection dot (dots come from `getSources()`).
- [ ] **Google sign-in** — the code path exists in [lib/auth/actions.ts](apps/web/lib/auth/actions.ts); once the Supabase provider is configured, verify the full flow on localhost and fix the callback if needed.

**Done when:** owner can sign in with Google, connect Calendar, and see today's real events in the HOME schedule marked as gcal-sourced; disconnect wipes tokens.

---

## Step 5 — Health integration: Google Health API  ✅ CODE BUILT (2026-07-13) · ⚠️ owner setup + a Fitbit/Pixel Watch to see data

**Verified (2026-07-13):** the **Google Health API is real and web-usable** — a server-side REST API at `https://health.googleapis.com/v4/`, the successor to the Fitbit Web API. Key facts that shaped the build:
- **Data source: a Fitbit or Google Pixel Watch** (plus manual entries in Google Health). **No supported device ⇒ no fitness data.**
- **Nutrition (calories + macros) IS available** via the `googlehealth.nutrition.readonly` scope — a **MyFitnessPal food log linked inside Google Health** surfaces here, so `calories`/`protein`/`carbs`/`fat`/`fiber` can sync (our `calories` field is intake, target ~2000). Manual entry stays open as the fallback. The nutrition dataType/field mapping is **best-effort** (Google's per-type reference wasn't fully confirmable) — confirm against one live response after linking MFP.
- Scopes are **Restricted** (`.../googlehealth.activity_and_fitness.readonly`, `.../sleep.readonly`, `.../nutrition.readonly`): fine for the owner as an OAuth **test user** now; a **public launch needs Google's restricted-scope verification** (privacy/security review, possibly CASA).
- Read endpoint: `GET /v4/users/me/dataTypes/{kebab-type}/dataPoints?filter={snake_type}.interval.civil_start_time >= "..." AND ... < "..."`.

**Built (all verified: typecheck/build/63 tests green, routes + UI browser-checked):**
- [x] Verify current API docs (above).
- [x] OAuth routes `app/api/integrations/google-health/{start,callback}` — clone of the reviewed Calendar flow (HMAC-bound state cookie `gh_oauth_state`, `verifyOAuthState`, tokens encrypted, provider `google-health`).
- [x] `lib/integrations/google-health.ts` — day sync: steps (`steps.count`), sleep (session-interval hours), calories (best-effort energy field). **Manual-wins precedence** (only fills blank fields on a manual row). Per-metric failure isolation. All fetches via `assertPublicUrl` + `redirect:"error"`.
- [x] `syncGoogleHealth` action + **Google Health row in LinkedApps** (CONNECT popup / SYNC TODAY / DISCONNECT) + **top-bar dots wired** (ConsoleShell reflects real connected status).
- [ ] **Provisional mapping to confirm once live:** `calories`/`sleep` field extraction is best-effort (steps is confirmed). When the owner connects a device, inspect one real `dataPoints` response and tighten `readCalories`/`readSleepHours` if needed.
- [ ] Apple Health (HealthKit) remains Phase 3 (iOS device-only) — unchanged.

**Owner setup to go live (Appendix guide A — Health additions):**
1. Google Cloud → same project → **Enable the Google Health API**.
2. OAuth consent screen → add the two `googlehealth.*.readonly` scopes (you'll get a "restricted scope" notice — OK as a test user).
3. Credentials → your OAuth client → add redirect URI `http://localhost:3000/api/integrations/google-health/callback` (and the prod equivalent later).
4. Have a **Fitbit or Pixel Watch** syncing to Google Health, then click **CONNECT → SYNC TODAY** on the Account page.

**Done when:** owner (with a device) connects Google Health and that day's steps/calories/sleep appear on the HEALTH tab; manual entry still works and takes precedence; disconnect wipes tokens.

---

## Step 6 — Polish pass (explicitly deferred until now by the owner)

The app was built "prototype-first"; this is the promised quality pass. Work through per-tab:

- [ ] **`next/font` migration** — replace the Google Fonts `<link>` in [app/layout.tsx](apps/web/app/layout.tsx) with `next/font` self-hosting (Rajdhani + JetBrains Mono). Then tighten the CSP in [lib/security/csp.ts](apps/web/lib/security/csp.ts): drop the fonts.googleapis/gstatic allowances and move toward nonce'd styles (the `TODO(P9)` in that file).
- [ ] **Responsive layout** — the consoles are desktop-first fixed grids (e.g. HOME's 3-column grid, TRACK stat rows). Add breakpoints so tablet/mobile stack sensibly. Test at 1280/768/375 via the browser-pane `resize_window`.
- [ ] **Accessibility** — keyboard nav + visible focus states on all interactive elements (many are bare `<button>`/`<input>` with `outline: none`), `aria-label`s on icon-only buttons, contrast check of the dim/faint text colors on the dark palette (WCAG AA), form labels on the auth pages.
- [ ] **Reduced motion** — honor `prefers-reduced-motion` for the dial/bar/count-up/scanline animations (`MOTION` tokens in `@dashboard/config`).
- [ ] **Animation parity sweep** vs the handoff motion spec (dial/bar ~650 ms cubic ease-out, points count-up ~500 ms, first-mount 0→value ~1300 ms) — most exist on HOME; confirm on TRACK/HEALTH after Step 2.
- [ ] **Empty/error states** — every tab should look intentional with zero data (new user) and render server errors as styled panels, not blank space.
- [ ] **Inline-style cleanup (optional, judgment call)** — components use large inline `style` objects; migrating hot spots to Tailwind classes improves consistency, but don't churn everything for its own sake.

**Done when:** the app is usable at mobile width, passes a keyboard-only walkthrough, honors reduced motion, and fonts are self-hosted with a tighter CSP. Screenshot each tab at desktop + mobile as proof.

---

## Step 7 — Security finalization (SECURITY.md §11 checklist)

Mostly mechanical; a few items are OWNER actions:

- [ ] **Durable rate-limit store** — swap the in-memory Map in [lib/security/rate-limit.ts](apps/web/lib/security/rate-limit.ts) for Upstash Redis / Vercel KV (keep the same `clientKey` logic — it was security-reviewed). Keep the in-memory path as a dev fallback when the KV env is absent. *(OWNER: create the Upstash/KV instance, add env vars — **Appendix guide C**.)*
- [ ] **Rotate the `service_role` key** *(OWNER — it was pasted in chat during setup — **Appendix guide B, part 2**)*, update `apps/web/.env.local` and later the Vercel env.
- [ ] **CI on GitHub Actions** — new `.github/workflows/ci.yml`: `npm ci`, `typecheck`, `test`, `build`, `npm audit --audit-level=high`, and gitleaks secret scanning. Add the lint guard SECURITY.md asks for: block `@/lib/supabase/server` and `@/lib/security/*` imports from client components (an eslint `no-restricted-imports` scoped rule or a small script).
- [ ] **`npm audit`** — re-check the 2 moderate findings (Next's bundled postcss, build-time only); bump Next.js minor if a fix exists.
- [ ] **Data export/delete path** — ACCOUNT tab: "Export my data" (server action bundling the user's rows from all tables into a JSON download) and "Delete my account" (confirmation flow → server-side delete of all user rows + auth user). Both RLS/user-scoped, rate-limited.
- [ ] **Re-run the multi-agent adversarial audit** over the §9c fixes + all new code from Steps 2–6 (AI proxy and OAuth flows are the highest-risk new surface — SSRF, token handling, prompt-injection-to-exfiltration in capability prompts). Record findings in SECURITY.md §9d and fix HIGHs before deploy.
- [ ] **`IMG_7824.HEIC` in git history** — OWNER call on whether to rewrite history (it's a private repo; fine to defer).

---

## Step 8 — Deploy to Vercel (activates the rollover cron)  ⚠️ OWNER account — **Appendix guide D**

- [ ] Create the Vercel project from the GitHub repo, root = `apps/web` (monorepo: set the root directory; `vercel.json` with the hourly cron is already in `apps/web/`).
- [ ] Set env vars in Vercel (Production + Preview): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (the **rotated** one), `APP_ENCRYPTION_KEY`, `CRON_SECRET` (fresh random), `NEXT_PUBLIC_SITE_URL` (the prod URL), `GOOGLE_CLIENT_ID/SECRET`, KV/Upstash vars.
- [ ] Supabase Auth: add the prod URL to redirect allow-list; update the Google OAuth redirect URIs.
- [ ] Verify on the live domain: sign-up/sign-in, cookie flags (httpOnly/Secure/SameSite), CSP headers per route, one manual cron hit (`curl -H "Authorization: Bearer $CRON_SECRET" https://<prod>/api/cron/rollover`), then confirm the scheduled run settles a real day (check `daily_records` next morning: streaks advance, TRACK heatmap fills).
- [ ] Run `scripts/verify-p4.mjs` pointed at prod once.

**Done when:** the owner uses the app for a full day and the next morning shows a settled day, advanced streak, and updated rank — the core loop working unattended.

---

## Step 9 — Desktop app (Tauri v2) + release CI  ⚠️ needs a machine with Rust — **Appendix guide E**

Follow [apps/desktop/README.md](apps/desktop/README.md) exactly:

- [ ] On the owner's Mac (this machine has no Rust yet — `rustup` install is an OWNER-approved step): scaffold `src-tauri/` with the Tauri CLI, drop in the existing `tauri.conf.json`, add icons.
- [ ] Point the shell at the deployed Vercel URL; `cargo tauri build` → `.dmg`; verify sign-in + a full day flow inside the desktop window.
- [ ] CI: `tauri-apps/tauri-action` workflow on tag push for macOS (+ Windows/Linux if wanted); code-signing/notarization is an OWNER decision (needs an Apple Developer account) — unsigned local builds are fine for personal V1 use.

---

## Step 10 — Final wrap-up

- [ ] Re-run everything: `npm run typecheck && npm run test && npm run build`, RLS isolation script against prod DB, full-tab browser walkthrough on prod.
- [ ] Update PROGRESS.md snapshot table to V1-complete state; check off SECURITY.md §11 items.
- [ ] Push; tag `v1.0.0`.

---

## Beyond V1 — planned next phase (owner, 2026-07-12)

> Not part of V1 — do NOT start until V1 (Steps 1–10) is shipped. Recorded here so the architecture stays compatible.

**Post-V1: ground the AI assistant with RAG over a specific dataset.** After V1, the owner plans to use **RAG (retrieval-augmented generation)** to specialize an existing AI model on a specific dataset — so the assistant answers from that corpus rather than only the user's live app data.

Notes for whoever builds this:
- **RAG, not fine-tuning.** This retrieves relevant chunks from the dataset at query time and injects them into the prompt — it does *not* retrain model weights. (If the owner later wants true fine-tuning instead, that's a separate, heavier effort with different cost/tooling.) Confirm the dataset, its source, and the intended use with the owner before building.
- **Fits the existing BYOK boundary.** It slots in behind the Step-3 `/api/assistant` proxy + provider-adapter interface: add a retrieval step (embed the query → vector search → prepend the top matches as context) before the adapter call. No change to how user keys are handled.
- **Storage option already on hand:** Supabase Postgres supports `pgvector` — a natural place for the embeddings table (RLS-scoped like everything else), avoiding a new external vector DB.
- **Security carries over:** the same server-authoritative, secrets-server-side, SSRF-guarded rules apply; treat retrieved dataset content as untrusted input to the model (prompt-injection surface — keep the assistant read-only, per the retracted-scope note in PROGRESS.md §1).

---

## Open product decisions (surface to the owner — do NOT decide unilaterally)

| Decision | Context | Where noted |
|---|---|---|
| ~~Health provider~~ | **RESOLVED 2026-07-12: Google Health API** (Fit REST successor) — see Step 5 | Step 5 |
| **Gate `>=5` habits edge case** | A user with <5 active habits can never open the task-points gate (faithful to prototype). Keep or scale to `hDone === habits.length`? | `packages/engine/src/score.ts` comment |
| **Goals feature** | `goals` table exists, zero UI. Needed for "Appraise a goal" AI action. Build minimal CRUD or defer? | Step 3 |
| **Scoring asymmetry** | Worst day −250 vs best +212.5; tunable in `@dashboard/config` if the owner wants rebalancing | PROGRESS.md §5 |
| **Git history rewrite** | `IMG_7824.HEIC` in history of a private repo | SECURITY.md §9c |
| **Desktop code-signing** | Needs Apple Developer account ($99/yr) | Step 9 |

## Suggested step → session mapping

Steps 2 and 3 are pure agent work and can start immediately (Step 1 first if DB access is available). Steps 4, 5, 7 (rotation/KV), 8, 9 each have an owner-action gate — every one has a walkthrough in the Appendix below, so batch them: *Google Cloud creds (guide A), migrations + key rotation (B), Upstash/KV (C), Vercel (D), Rust install (E)*. One step per session is a comfortable size; Step 6 (polish) is the largest and can split into 6a fonts/CSP, 6b responsive, 6c a11y/motion.

---

# Appendix — Owner-action guides (step-by-step)

Everything below is for **the owner (Abhi)** to do by hand — agents can't (or shouldn't) do these because they need your Google/Supabase/Vercel accounts or install software on your machine. Each guide says which Step it unblocks. Do them in any order; A + B unblock the most.

## Guide A — Google Cloud credentials (unblocks Steps 4 & 5: Google sign-in, Calendar, Health)

One Google Cloud setup covers all three Google features. ~15 minutes.

1. Go to https://console.cloud.google.com → project dropdown (top-left) → **New Project** → name it `synapseos` → Create, and make sure it's selected.
2. **Enable the APIs:** menu ☰ → *APIs & Services* → *Library* → search **"Google Calendar API"** → Enable. Then search **"Google Health"** and enable the Google Health API the same way. (If the agent implementing Step 5 tells you the API has a different exact name, enable the one they name.)
3. **Consent screen:** *APIs & Services* → *OAuth consent screen* → User type **External** → fill only the required fields (app name `SynapseOS`, your email twice) → Save. Under **Test users**, add your own Gmail — while the app is in "Testing" mode only test users can sign in, which is perfect for a personal V1 (no Google review needed).
4. **Scopes:** on the consent screen's *Scopes* step, add: `.../auth/calendar.readonly` plus the read-only Google Health scopes the Step-5 agent asks for (they'll give you the exact strings after verifying the docs). You can come back and add scopes later.
5. **Create the client:** *APIs & Services* → *Credentials* → *Create Credentials* → **OAuth client ID** → type **Web application** → name it `dashboard-web`. Add ALL of these **Authorized redirect URIs** (you can add the production ones later when Step 8 gives you the URL):
   - `https://damrqhtagaacygolqrly.supabase.co/auth/v1/callback`  ← Google sign-in
   - `http://localhost:3000/api/integrations/google/callback`  ← Calendar (dev)
   - `http://localhost:3000/api/integrations/google-health/callback`  ← Health (dev)
6. Click Create → copy the **Client ID** and **Client Secret**.
7. **Give them to the app:** open `apps/web/.env.local` and fill in `GOOGLE_CLIENT_ID=` and `GOOGLE_CLIENT_SECRET=` (never commit this file — it's gitignored).
8. **Turn on Google sign-in:** Supabase dashboard (https://supabase.com/dashboard, project `damrqhtagaacygolqrly`) → *Authentication* → *Providers* → **Google** → toggle on → paste the same Client ID + Secret → Save.
9. Tell the agent it's done — they'll verify the flows.

## Guide B — Supabase: apply migrations + rotate the service key (unblocks Steps 1 & 7)

**Part 1 — apply migrations `0004` + `0005`** (~5 minutes):
1. Supabase dashboard → your project → **SQL Editor** → *New query*.
2. On your Mac, open `supabase/migrations/0004_seed_default_habits.sql`, copy ALL of it, paste into the editor, press **Run**. "Success. No rows returned" is the expected result.
3. Repeat with `supabase/migrations/0005_p9_hardening.sql`.
4. If either errors with "already exists", that part was applied before — safe to ignore; tell the agent the exact message if unsure.

**Part 2 — rotate the `service_role` key** (do this AFTER any agent work that's mid-flight is paused; the old key stops working instantly):
1. Supabase dashboard → *Settings* (gear) → **API** → find **`service_role`** under Project API keys → click the rotate/regenerate icon → confirm.
2. Copy the new key. Open `apps/web/.env.local` → replace the value of `SUPABASE_SERVICE_ROLE_KEY=` with it.
3. If Vercel is already set up (Step 8), also update it there: Vercel project → *Settings* → *Environment Variables* → edit `SUPABASE_SERVICE_ROLE_KEY` → redeploy.
4. Sanity check: `npm run dev --workspace web`, sign in, toggle a habit — if that works, the rotation is complete.

## Guide C — Upstash Redis for rate limiting (unblocks part of Step 7)

1. Go to https://console.upstash.com → sign up (free tier is plenty) → **Create Database** → type Redis → region closest to your Vercel region (default US East is fine) → Create.
2. On the database page, find the **REST API** section → copy `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.
3. Add both lines to `apps/web/.env.local`, and later to Vercel env vars (Step 8).
4. Tell the agent — they'll write the code that uses it (the app keeps working without these vars using the in-memory dev fallback).

## Guide D — Vercel deploy (unblocks Step 8; do AFTER guides A–C and Step 7)

1. Go to https://vercel.com → sign up/in **with your GitHub account** → *Add New…* → *Project* → Import `abhinav-rb/Dashboard` (grant Vercel access to the private repo when prompted).
2. In the import screen: **Root Directory** → click Edit → select `apps/web`. Framework should auto-detect Next.js. Don't deploy yet.
3. **Environment Variables** — add every one of these (values from `apps/web/.env.local`, except where noted):
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (the **rotated** one from Guide B)
   - `APP_ENCRYPTION_KEY`
   - `CRON_SECRET` — generate a FRESH value: run `openssl rand -hex 32` in Terminal and paste the output
   - `NEXT_PUBLIC_SITE_URL` — your production URL, e.g. `https://dashboard-xxxx.vercel.app` (you can set it after the first deploy shows you the URL, then redeploy)
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (Guide A)
   - `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (Guide C)
4. Click **Deploy** and note the production URL.
5. **Point the auth at production:** Supabase → *Authentication* → *URL Configuration* → set Site URL to the production URL and add `https://<prod-url>/**` to Redirect URLs. Google Cloud (Guide A step 5) → add the production versions of the three redirect URIs.
6. Vercel reads `apps/web/vercel.json` automatically → check *Project → Settings → Cron Jobs* shows the hourly `/api/cron/rollover` job.
7. Tell the agent the URL — they'll run the live verification (cookies, CSP, manual cron hit, next-morning settle check).

## Guide E — Rust + Tauri toolchain on your Mac (unblocks Step 9)

1. Install Xcode Command Line Tools: open Terminal → `xcode-select --install` → follow the popup (skip if already installed).
2. Install Rust: `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh` → press Enter for the default install → then `source "$HOME/.cargo/env"`.
3. Verify: `rustc --version` prints a version.
4. Install the Tauri CLI: `cargo install tauri-cli --locked` (takes a few minutes to compile).
5. Tell the agent — they'll scaffold `src-tauri/`, wire the existing `apps/desktop/tauri.conf.json`, and build the `.dmg`. (Code-signing needs an Apple Developer account, $99/yr — optional for personal use; unsigned builds run fine on your own Mac via right-click → Open.)
