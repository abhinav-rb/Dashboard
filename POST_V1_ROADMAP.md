# SynapseOS — Post-V1 Roadmap

Everything we plan to build **after** the V1 web launch. V1 (the deployed web app at
`https://www.synapseos.bio`) is covered by [V1_COMPLETION_PLAN.md](V1_COMPLETION_PLAN.md)
and [DEPLOY.md](DEPLOY.md); native/desktop groundwork lives in [MOBILE.md](MOBILE.md).
This file is the forward-looking backlog — read it top to bottom for context, then pick
an item. Each item lists **goal → why → how (with real files) → owner-needed vs code → effort**.

_Last updated: 2026-08-02. Status: V1 web app live; downloadable shells for desktop
(Tauri) + Android (Capacitor) scaffolded to the toolchain edge — items 4 & 5, code
complete, owner runs the platform build._

---

## Suggested sequencing

1. **Onboarding sequence** — highest UX leverage; every new user hits it first.
2. **UX overhaul (tabs → right rail + polish)** — pairs naturally with onboarding.
3. **RAG schedule-optimization pipeline** — the big AI differentiator.
4. **Android app** — store presence once the web UX is settled.
5. **Downloadable desktop app** — reuses the same deployed URL; lowest urgency.

Items 1–2 are pure code (no owner setup). Items 3–5 need an external decision or account.

---

## 1. New-user onboarding sequence

**Goal.** A guided first-run flow the moment a user creates an account, so nobody lands
on an unexplained empty console.

**Why.** Today `handle_new_user` (migration `0004`) silently seeds 5 default habits and
the ranking system is undocumented in-app. New users don't know what the numbers mean or
how to connect their data. Onboarding converts "confusing" into "guided."

**The four steps (as requested):**
1. **Set your 5 habits.** Pre-fill the current defaults (`Write once a day`, `Draw once a
   day`, `Learn something new`, `Read 20 pages`, `Meditate 10 minutes`) but let the user
   rename/replace all five. Writes straight to the `habits` table (same shape migration
   `0004` seeds).
2. **Explain the ranking system.** A short, skippable explainer of Held Points, the Gate
   (opens at ≥5 habits done), streaks, and ranks — sourced from
   [points-ranking-system.md](points-ranking-system.md) so copy stays in sync.
3. **Connect your MCPs / data sources.** Reuse the existing "Linked Apps" UI
   ([apps/web/app/account/LinkedApps.tsx](apps/web/app/account/LinkedApps.tsx)): Google
   Calendar, Google Health, Canvas, and the BYOK AI provider. (See the MCP note below —
   this step is also where literal MCP-server connections land later.)
4. **UI tour.** A guided walkthrough of the six tabs (HOME, WRITE, TRACK, HEALTH, AI,
   ACCOUNT) — coach marks or a stepped spotlight.

**How (code).**
- Add `onboarded_at timestamptz` to `profiles` (new migration `0007`). Null = not yet done.
- New `/onboarding` route (or a full-screen modal in [ConsoleShell.tsx](apps/web/app/ConsoleShell.tsx)).
  Middleware/HOME redirects to it while `onboarded_at IS NULL`; a "Skip for now" sets it anyway.
- Step 1 replaces the blind default-seed with a real chooser; keep the `0004` seed as the
  fallback for anyone who skips.

**Owner-needed:** none. **Effort:** M.

---

## 2. UX overhaul — move the tabs to the right + polish

**Goal.** Move primary navigation from a top strip to a **right-hand vertical rail**, plus
a sweep of UX improvements.

**Why.** A right rail frees vertical space, reads as a more app-like layout, and sits
under the thumb on wide screens.

**How (code).**
- [apps/web/app/TabStrip.tsx](apps/web/app/TabStrip.tsx) is today a horizontal `<nav>`
  (flex row, `borderBottom`). Convert it to a **sticky vertical rail docked right**:
  flex-column, right border/divider, icons+labels stacked. Keep the 44px touch targets.
- [ConsoleShell.tsx](apps/web/app/ConsoleShell.tsx) becomes a two-column layout
  (content + right rail) — e.g. a CSS grid `1fr auto`.
- **Responsive:** on mobile, collapse the rail to a bottom tab bar or a slide-in drawer
  (the top strip doesn't survive a narrow right rail).

**"Anything that makes the UX better" — concrete backlog** (candidates surfaced along the way):
- [ ] Add `apps/web/app/error.tsx` (+ per-tab boundaries) so a backend hiccup degrades
      gracefully instead of a blank 500 — noted during the go-live review.
- [ ] Surface `?error=oauth` / `?error=auth` on the login page (today OAuth failures are
      silent).
- [ ] Loading skeletons / optimistic UI on habit + task toggles.
- [ ] Empty states with a CTA (e.g. TRACK before any data).
- [ ] Toast / inline feedback on save/connect/sync actions.
- [ ] Keyboard navigation + focus states across the console.
- [ ] A 512×512 maskable PNG app icon (crisper install/adaptive icons — see MOBILE.md).

**Owner-needed:** none. **Effort:** S–M (rail S; polish ongoing).

---

## 3. RAG pipeline — AI daily-schedule optimization

**Goal.** Give the BYOK AI assistant memory of the user's own history so it can generate
and optimize daily schedules grounded in what actually works for them. This is the
"post-V1 RAG" from the original plan, now scoped to **schedule optimization**.

**Why.** A generic LLM guesses; a retrieval-augmented one reasons over *this* user's real
completion patterns, calendar load, and energy signals.

**How (architecture sketch).**
- **Corpus:** per-user habit-completion history, `daily_records`, schedule items, Google
  Calendar events, Google Health signals (sleep/steps), points/streak trajectory.
- **Index:** embed those into a vector store — **pgvector in Supabase** keeps it in-stack
  and lets **RLS enforce per-user isolation** on the embeddings (critical — never mix
  users' data).
- **Retrieve + augment:** at assistant query time, pull the most relevant history and
  inject it into the prompt to ground schedule suggestions. Wire into the existing
  assistant route (`apps/web/app/api/assistant/`).
- **Refresh:** extend the nightly cron ([apps/web/app/api/cron/rollover](apps/web/app/api/cron/rollover))
  to re-embed each user's latest day.
- Stays **BYOK** — the user's own model key does inference; we only supply retrieval.

**Owner-needed:** an embedding-provider / vector-store decision (pgvector vs external).
**Effort:** L.

---

## 4. Android app (Android-first)

**Goal.** A real Play Store app. **Scope: Android only for now** — defer iOS, so **no Apple
Developer fee ($99/yr) yet**; Google Play is a **$25 one-time** account.

**Why.** Store presence + a home-screen app without maintaining two native pipelines.

**How.** Follow [MOBILE.md](MOBILE.md) **Tier 1 (Capacitor)**, Android target only —
Capacitor wraps the *deployed URL* in a native shell, least effort for a server-rendered
app. (Tier 2 Tauri-Android also works but is heavier; Capacitor recommended.)

**Scaffolded (2026-08-02):** the Capacitor project lives in
[apps/mobile/](apps/mobile) — `capacitor.config.ts` (appId `com.synapseos.app`,
`server.url` → the live site), deps, placeholder `www/`, and a runbook. It's a
self-contained project (not part of the root npm workspace). Owner runs
`npm install && npx cap add android` then builds in Android Studio.

**Pre-wrapper checklist (from MOBILE.md):**
- [x] Add the native origin (`capacitor://localhost`) to `connect-src` in
      [apps/web/lib/security/csp.ts](apps/web/lib/security/csp.ts) — done (+ test).
- [ ] Route Google OAuth through **Chrome Custom Tabs** with a deep-link/custom-scheme
      return (embedded webviews are rejected by Google — the redirect fallback we already
      built is the right foundation). **The one remaining native step** — see
      [apps/mobile/README.md](apps/mobile/README.md); email/password works without it.
- [x] 512×512 maskable PNG icon for the adaptive launcher icon — done
      (`apps/web/public/icons/` + a 1024 source in `assets/branding/`).

**Owner-needed:** Android Studio + a **Google Play account ($25 one-time)**. **Effort:** M
(now S — just `cap add android`, icons, and the OAuth deep link).

_iOS is explicitly out of scope for now; revisit after Android ships (adds the Apple
Developer account + a Mac/Xcode build)._

---

## 5. Downloadable desktop application

**Goal.** An installable desktop app users can download and run.

**Why.** A dock/taskbar presence and an OS window, without a separate codebase — it loads
the same deployed web app.

**How.** The **Tauri v2 shell in [apps/desktop/](apps/desktop)** is finished to the
edge of the toolchain (2026-08-02): a branded loading/offline shell pointed at the
deployed URL, production-ready `tauri.conf.json`, and an icon source. Owner installs
Rust and runs `cargo tauri build` → **`.dmg` (macOS), `.msi`/`.exe` (Windows),
`AppImage` (Linux)**.

**Pre-reqs:**
- [ ] Rust + Tauri toolchain — see [V1_COMPLETION_PLAN.md](V1_COMPLETION_PLAN.md) **Guide E**.
- [x] Add the `tauri://…` origin to `connect-src` in `lib/security/csp.ts` — done (+ test).
- [x] Shell points at the deployed URL, with offline/reconnect handling; icon source
      ready (`assets/branding/icon-source-1024.png` → `cargo tauri icon`).
- [ ] (Optional) code-signing — unsigned builds run locally; signing needs Apple ($99/yr)
      / Windows certs for a clean install on other machines.

**Owner-needed:** Rust toolchain install; optional signing certs. **Effort:** M
(now S — install Rust, generate icons, `cargo tauri build`).

---

## MCP note (steps 1 & 3)

The onboarding "input all their MCPs" step starts by connecting the app's existing data
sources (Google Calendar, Google Health, Canvas, BYOK AI key) via
[LinkedApps.tsx](apps/web/app/account/LinkedApps.tsx). The natural next evolution — pairing
well with the RAG pipeline (#3) — is letting users connect **real MCP (Model Context
Protocol) servers** to the AI assistant, so it can act over their own tools/data. Track
that as a sub-item of #3 once the retrieval layer exists.

---

## Cross-references
- [V1_COMPLETION_PLAN.md](V1_COMPLETION_PLAN.md) — V1 build steps + owner setup guides.
- [DEPLOY.md](DEPLOY.md) — going-live runbook (env vars, Supabase config, cron).
- [MOBILE.md](MOBILE.md) — native strategy (PWA → Capacitor → Tauri) the Android plan builds on.
- [points-ranking-system.md](points-ranking-system.md) — source of truth for the onboarding ranking explainer.
- [PRD.md](PRD.md) / [BUILD_PLAN.md](BUILD_PLAN.md) — product + original build context.
