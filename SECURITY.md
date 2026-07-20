# Security Guide & Handoff — SynapseOS

> For everyone building this app. Read this before writing code that touches auth,
> user data, secrets, external services, or the AI. Last updated: 2026-07-09 (P9 pass).
>
> Status: **pre-beta.** Core security infrastructure is in place and verified, and the
> **P9 hardening pass** has fixed the §9b findings (see §9c). Still required before
> public launch: apply migration `0005` to the live DB, move the rate limiter to a
> durable store, re-run the adversarial audit, and rotate the exposed key (§11).

---

## 1. Threat model (what we're protecting)

- **Per-user private data** — journals, health metrics, tasks, schedule. Leakage
  across users is the #1 risk. Defended by Supabase **Row-Level Security (RLS)**.
- **A gamified points economy** — rank points must be **server-authoritative**.
  A client that can write its own `lifetime_points` breaks the whole product.
- **User secrets** — OAuth tokens (Google/Canvas/Health) and **BYOK AI keys**.
  These are encrypted at rest and never reach the browser.
- **Abuse** — credential stuffing, scraping, payload floods, SSRF via user URLs.

---

## 2. Non-negotiable rules while building

1. **Every mutation is server-side and re-validated.** UI may compute optimistically,
   but the server recomputes score/points from raw completions and writes them. Never
   trust a client-submitted point total, streak, or rank. (`daily_records` /
   `points_ledger` are client-**read-only** by DB grant — keep it that way.)
2. **Every user input passes a zod schema.** Use `apps/web/lib/security/validate.ts`.
   Add new inputs there; never hand-roll parsing in a route/action.
3. **RLS on every new table**, deny-by-default, `auth.uid() = user_id`, with `WITH
   CHECK` on writes. Follow the pattern in `supabase/migrations/0002_core_schema.sql`.
   Add a second-user test whenever you add a table.
4. **Secrets are server-only.** Anything that reads `SUPABASE_SERVICE_ROLE_KEY`,
   `APP_ENCRYPTION_KEY`, or a user's AI/OAuth token **must** start with
   `import "server-only";` (see `lib/supabase/server.ts`). Only `NEXT_PUBLIC_*`
   may reach the client, and only the RLS-guarded anon key qualifies.
5. **Never render user text as HTML.** No `dangerouslySetInnerHTML` with user
   content. React escapes by default — keep it that way. The CSP is a backstop,
   not a license.
6. **All external calls go through the server**, using the user's own tokens,
   after an SSRF check. The browser never talks to Google/Canvas/AI providers.
7. **Never log secrets.** No API keys, tokens, or full request bodies in logs.
   Redact before logging.

---

## 3. Rate limiting (implemented)

`apps/web/middleware.ts` + `lib/security/rate-limit.ts`, enforced before any route:

| Class | Limit | Applies to |
|---|---|---|
| **auth** | **5 attempts / 15 min / IP** | `/login`, `/signup`, `/auth/*`, `/api/auth/*` |
| api | 60 req / min / IP | `/api/*` and any non-GET |
| pages | 300 req / min / IP | page GETs |

- 429 responses include `Retry-After`; rate-limit internals are **not** leaked in
  prod (CBE-4).
- The matcher has **no file-extension carve-outs** — an earlier `.*\.png$` exclusion
  let `POST /login.png` bypass the limiter (found & fixed in the pass).
- ⚠️ **The store is in-memory** (per-serverless-isolate). It's best-effort defense-in-depth,
  **not sufficient at scale**. **Before public launch, swap `RateLimitStore` for
  Upstash Redis / Vercel KV** (the interface is the seam). Any new authentication
  route must match an `auth` prefix in `ruleForPath` or be added there.

---

## 4. Input validation & sanitization (implemented)

`lib/security/validate.ts`:
- Whitelist zod schemas per domain object; **reject** (never silently truncate)
  oversized strings; hard length caps in `LIMITS`.
- `readJsonBody()` rejects: bodies over 64 KiB (413, checked by declared **and**
  actual bytes), malformed JSON (400), schema violations (422).
- `sanitizeText()` strips C0/C1 control chars (keeps `\n`/`\t`), NFC-normalizes.
- `dateKey` rejects impossible dates and injection-shaped strings.
- **SSRF guard** `assertSafeBaseUrl()` for user-supplied AI base URLs: https-only,
  no credentials-in-URL, blocks loopback/RFC1918/link-local/`169.254.169.254`
  metadata/`.local`/`.internal`. **Covered by tests**, but see §7 for the DNS-rebinding gap.

---

## 5. Headers & CSP (implemented)

- **Per-request nonce CSP** (`lib/security/csp.ts`, applied in middleware). Production
  `script-src` is `'self' 'nonce-…' 'strict-dynamic'` — **no `'unsafe-inline'`** (CBE-1).
  The root layout reads the nonce (`app/layout.tsx`), which opts the app into dynamic
  rendering so Next nonces its own scripts. **If you add a static/ISR route, verify its
  scripts still carry the nonce**, or the CSP will block hydration.
- `connect-src` pins to the exact Supabase origin from `NEXT_PUBLIC_SUPABASE_URL`
  when set (wildcard only as a dev fallback) — a wildcard would allow exfiltration to
  an attacker's own Supabase project (CBE-2).
- Static headers (`next.config.ts`): `X-Content-Type-Options: nosniff`,
  `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, HSTS (prod),
  `X-Powered-By` off.
- `style-src` still allows `'unsafe-inline'` (the HUD theme + Google Fonts). Lower
  risk than scripts; tighten once fonts are self-hosted (§9, CBE-5).

---

## 6. Database security (migrations)

`supabase/migrations/` — applied with `supabase db reset`; **RLS is only enforced
once applied to a real project.**
- `0001` — `profiles` + RLS pattern + `SECURITY DEFINER` signup trigger (search_path pinned).
- `0002` — all core tables, owner-only RLS; `daily_records`/`points_ledger` are
  read-only to clients.
- `0003` — hardening: **column-level grants** so `api_key_enc`/`access_token_enc`
  are unreadable **and** unwritable via the API; `profiles` UPDATE column-scoped to
  `display_name`/`timezone` only (clients can't write points/streaks); server-authoritative
  tables have client writes revoked at the grant level.
- **Open items to verify on a live DB** (§11): cross-tenant FK abuse (can a user
  reference another user's `goal_id`/`habit_id`? add a trigger or policy check),
  and `enforce_habit_cap` under concurrent inserts (advisory lock or unique index).

---

## 7. AI (BYOK) security — planned, build it this way

- Store the user's key in `ai_credentials.api_key_enc`, **encrypted with
  `APP_ENCRYPTION_KEY`** (AES-GCM), decrypted only in a `server-only` module.
- All model calls go through a **server proxy**; the key never reaches the client
  or any log/error. Rate-limit the proxy per user.
- `assertSafeBaseUrl()` guards `openai-compatible` endpoints, but **hostname checks
  can be defeated by DNS rebinding** — the proxy **must also** resolve the host and
  re-check the IP at fetch time, and disable redirects (or re-validate each hop).
- The agent (future) can only call the same server Action Layer the user can — never
  give it privileged/service-role access. Log every AI action to `assistant_interactions`.

---

## 8. Secrets & env

- `.env.example` holds **empty placeholders only** — verified clean. Real values go
  in `.env.local` (git-ignored) or the Vercel/Supabase dashboards.
- `.gitignore` covers `.env*` (except `.env.example`), `node_modules`, `.next`, and
  local binaries. **Never commit a real key.** If one leaks, rotate it immediately —
  git history is forever.
- There is intentionally **no central AI key** (BYOK).

---

## 9. Audit results (2026-07-07 pass)

Multi-agent audit (adversarial verification). The **client-bundle-exposure** lens
completed; the other five lenses (secrets, SQL/RLS, middleware/headers, validation/SSRF,
supply-chain) were **cut short by usage limits and must be re-run** (§11). Findings:

| ID | Sev | Issue | Status |
|---|---|---|---|
| CBE-1 | medium | prod CSP allowed `'unsafe-inline'` scripts | **Fixed** — nonce + `strict-dynamic`, verified |
| CBE-2 | low | `connect-src` wildcard `*.supabase.co` = exfil endpoint | **Fixed** — env-pinned origin |
| CBE-3 | low | no `server-only` guard on server modules | **Fixed** — added; required on all secret modules |
| CBE-4 | info | rate-limit headers leaked pacing oracle | **Fixed** — omitted in prod |
| CBE-5 | info | runtime Google Fonts (IP leak, widened CSP) | **Deferred** — migrate to `next/font` (P5) |

---

## 9b. Round-2 audit findings (2026-07-07) — hand-triaged, NOT independently verified

The remaining 5 lenses (secrets, SQL/RLS, middleware, validation/SSRF, supply-chain)
completed the find phase, but the adversarial refuters hit the usage limit — so these
are triaged by hand, not machine-verified. **All are pre-beta / dormant** (no live
backend; the SSRF guard and validation schemas aren't wired to any route yet), so the
risk is latent — **fix before wiring the relevant feature / before launch.**

**Database / RLS** (`migrations/`)
- **HIGH — cross-tenant foreign keys.** A user can set `tasks.goal_id` /
  `schedule_items.goal_id` to *another user's* goal, or `habit_completions.habit_id`
  to another user's habit — RLS checks the child row's `user_id`, not the parent's
  owner. Fix: a `BEFORE INSERT/UPDATE` trigger (or policy) asserting the referenced
  parent's `user_id = auth.uid()`. (Mitigated: attacker must know the target UUID.)
  **Empirically confirmed 2026-07-07** during P2 verification — user B successfully
  created a task referencing user A's `goal_id`.
- **MED — migration `0003` column-hardening is over-restrictive (found during P2
  verification).** Revoking table-level SELECT and granting column-level SELECT makes
  `ai_credentials` / `connected_sources` return `permission denied for table` to
  authenticated clients — they can't read even the *safe* columns (status/provider/
  model) the UI needs in P6/P7. It **fails secure** (encrypted columns are definitely
  hidden; tables are unused today, so no current impact), but redesign before P6/P7:
  keep encrypted tokens in a **private schema** (not API-exposed) or expose a **view**
  of safe columns; the base table stays service-role-only.
- **MED — `enforce_habit_cap` TOCTOU.** Count-then-insert races let concurrent inserts
  exceed 5 active habits. Fix: advisory lock, or a capped unique index on position.
- **MED — `handle_new_user` stores unsanitized `raw_user_meta_data->>'name'`** as
  `display_name` (attacker-influenced via OAuth profile). Safe *only* because React
  escapes on render — never render it as raw HTML.
- **LOW — `goals.appraisal_points` is client-writable.** Once appraisal crediting
  exists (P7) it's a points-inflation channel. Fix: column-scope the grant server-only,
  like `profiles.lifetime_points`.

**Rate limiting / middleware**
- **HIGH — IP key uses the FIRST `x-forwarded-for` hop**, which is client-appended on
  Vercel → an attacker rotates the header to get a fresh bucket per request and bypass
  the 5-attempt auth limit entirely. Fix: use the platform-trusted client IP
  (Vercel sets `x-real-ip`; or take the *rightmost* XFF hop), never the leftmost.
- **MED — in-memory store fail-OPEN eviction** under key flooding (can reset counters);
  folds into the "move to Upstash/KV" item.
- **MED — if `updateSession()` throws, middleware crashes** without the security
  response. Wrap in try/catch and fail closed.
- ~~Minor UX bug: `GET /login` got the strict auth rule (5/15 min)~~ — **FIXED
  (2026-07-07, during P2):** `ruleForPath` now applies the auth rule to *submissions*
  (non-GET) only; GET auth pages use the `pages` rule. Verified: 8× GET `/login` → all
  200, POST `/login` still caps at 5.

**Validation / SSRF** (`validate.ts` — guard not yet wired to any fetch)
- **HIGH — `assertSafeBaseUrl` bypasses:** IPv4-mapped IPv6 `[::ffff:127.0.0.1]`,
  decimal/octal/hex IPs (`https://2130706433`), trailing-dot FQDN
  (`metadata.google.internal.`), and `0.0.0.0` all pass. Fix: normalize the host and
  block by *resolved* IP class; reject non-DNS numeric hosts.
- **HIGH — DNS-rebinding is a comment only.** The P7 server proxy MUST re-check the
  resolved IP at fetch time and disable redirects (or re-validate each hop).
- **MED — `sanitizeText` misses bidi-override (U+202E) / zero-width / format chars** →
  spoofing/homograph payloads persist. Add them to the strip set.
- **LOW — `readJsonBody` has no JSON nesting-depth cap** before parse. **LOW** — the
  `fd`/`fe80` IPv6 prefix checks are textual, incomplete, and cause false positives.

**Supply chain**
- **LOW — vitest major mismatch** (v4 in `apps/web`, v3 in `packages/engine`) — align.
- **INFO — the 2 moderate `npm audit` postcss findings are not reachable** (Next's
  internal copy; the build uses a patched postcss).

**Secrets / privacy**
- **MED — `IMG_7824.HEIC` (personal photo, possible GPS/EXIF PII) remains in git
  history** (commit `fb8a0fb`) though removed from the tree. Purging needs a history
  rewrite (BFG / `git filter-repo`) + force-push — **owner's call** (disruptive).

---

## 9c. P9 hardening pass (2026-07-09) — §9b findings resolved

All items in §9b were worked through. Status per finding:

**Fixed in code (built + tested, 76 tests green):**
- **XFF IP-keying (HIGH)** → `clientKey` now prefers `x-real-ip` (platform-set,
  unspoofable) and otherwise uses the **rightmost** XFF hop, never the client-supplied
  leftmost. (`rate-limit.ts`, test updated.)
- **SSRF host encodings (HIGH)** → `assertSafeBaseUrl` now normalizes the host (trailing
  dot, IPv6 brackets) and rejects decimal/octal/hex numeric hosts, IPv4-mapped IPv6, and
  `0.0.0.0`; the `fd`/`fe80` checks are IPv6-literal-scoped (no more false positives on
  real domains). New tests cover every bypass.
- **DNS-rebinding (HIGH)** → new `lib/security/ssrf.ts::assertPublicUrl()` resolves the
  host and re-checks **every resolved IP** at fetch time; the Canvas connector uses it and
  fetches with `redirect: "error"`. **Any future outbound fetch (AI proxy, OAuth) MUST use
  `assertPublicUrl` + no-follow redirects.**
- **`sanitizeText` bidi/zero-width (MED)** → strips bidi overrides (U+202A–202E, U+2066–2069),
  zero-width/directional marks (U+200B–200F), and BOM. Tested.
- **Middleware fail-open on throw (MED)** → `updateSession` is wrapped in try/catch; on
  error, protected routes redirect to `/login` (fail closed) and the CSP is still applied.
- **`readJsonBody` nesting depth (LOW)** → rejects JSON deeper than 16 levels (422).
- **vitest major mismatch (LOW)** → aligned to v4 across the monorepo.

**Fixed in migration `0005_p9_hardening.sql` (must be applied to the live DB):**
- **Cross-tenant FKs (HIGH)** → `BEFORE INSERT/UPDATE` triggers assert `tasks.goal_id` /
  `schedule_items.goal_id` / `habit_completions.habit_id` reference a parent owned by the
  same user.
- **`enforce_habit_cap` TOCTOU (MED)** → per-user `pg_advisory_xact_lock` serializes cap checks.
- **`goals.appraisal_points` client-writable (LOW)** → UPDATE column-scoped to
  `title`/`description`/`status`; points are server-only.

**Resolved by design (documented, no code change needed):**
- **`0003` over-restrictive column grants (MED)** → `ai_credentials` / `connected_sources`
  are intentionally read **server-side via the admin client, scoped to the session user**
  (`lib/data/{ai,integrations}.ts`). The base tables stay unreadable by the anon/authenticated
  roles — this is the intended posture, and the encrypted key columns are never returned to
  the client. (A safe-columns view is an option if we ever need anon-client reads.)
- **`handle_new_user` unsanitized `display_name` (MED)** → accepted: it is only ever rendered
  as escaped React text (never raw HTML), so it cannot execute. Re-evaluate if it's ever used
  in a non-HTML sink (emails, headers).

**Still open (owner action / infra):**
- In-memory rate-limit store → move to Upstash/Vercel KV before scale (§3, §11).
- `IMG_7824.HEIC` in git history → history rewrite is the owner's call (§9b).
- Re-run the multi-agent adversarial audit and rotate the exposed `service_role` key (§11).

---

## 9d. Google Calendar OAuth review (Step 4) — multi-agent, all findings fixed

A 6-lens adversarial review (each finding double-verified) ran over the new
per-user Google Calendar OAuth connector (`lib/integrations/google*.ts`,
`app/api/integrations/google/{start,callback}`, the popup closer, sync action,
LinkedApps popup). The four hardest lenses — **session-binding, SSRF, token
handling, open-redirect/popup** — came back clean (tokens bound to the session
user; every outbound fetch uses `assertPublicUrl` + `redirect:"error"`; tokens
encrypted at rest and never sent to the client; popup `postMessage` pinned to the
app origin on both ends). Four **low**-severity findings were confirmed and fixed:

- **OAuth `state` not bound to the user (account-linking CSRF under cookie
  injection).** State is now HMAC-signed to the session user (`lib/integrations/
  oauth-state.ts`) and re-verified against `getUser().id` in the callback, so an
  injected/attacker-minted state for a different account is rejected. The
  single-use `g_oauth_state` cookie is now cleared on **every** callback exit path.
- **Event ending at next-day midnight** collapsed to a 30-min stub → now clamps to
  24:00.
- **Overnight events that started the previous day** were placed at the wrong time
  → the mapper now anchors the in-day portion (previous-day start → 00:00).
- **Swallowed Supabase write errors** (false "connected"; non-idempotent re-sync)
  → the callback upsert and the sync delete/insert now check `{ error }`.

Not adopted (noted): PKCE on the code exchange — defense-in-depth beyond the
user-bound state, which already closes the CSRF; add if the flow ever moves to a
public client. Tests cover the state binding and all event-mapping edge cases.

## 9e. Google Health connector review (Step 5) — security clean, 3 correctness fixes

A 4-lens adversarial review (double-verified) ran over the new Google Health
connector (`lib/integrations/google-health.ts`, the `google-health` OAuth routes,
LinkedApps/ConsoleShell changes). The **two security lenses — CSRF/session-binding
parity and cross-provider isolation — came back clean**: the Health flow matches the
reviewed Calendar flow (HMAC user-bound state, path-scoped `gh_oauth_state` cookie,
provider-scoped `connected_sources` writes, `redirect_uri`-bound code redemption,
tokens encrypted + never client-exposed, all fetches via `assertPublicUrl` +
`redirect:"error"`). Three **correctness/reliability** findings were fixed:

- **Sleep mis-attributed to the bedtime day** (med) → `readSleepHours` now attributes
  a night to the **wake day** (queries the prior evening, keeps sessions that *end* on
  the target day) — matching how Fitbit/Pixel report sleep.
- **Swallowed errors → false "connected"** (low) → if every metric fetch fails (revoked
  token / outage), the sync now throws instead of stamping `connected`/`last_sync`.
- **Shared popup closer misattributed Health errors to the Calendar row** (low) → the
  closer now carries a `provider` discriminator so errors surface on the right row.

## 9f. Step 7 re-audit (2026-07-13) — AI proxy + export/delete clean, 1 HIGH fixed

Adversarial re-audit (3 lenses, double-verified) over the un-reviewed surface. The
**AI-proxy and data-export/delete lenses came back clean** (BYOK key decrypted
server-side only + redacted from errors; every provider call through
`assertPublicUrl`; export excludes encrypted tokens/keys; export/delete strictly
session-scoped with in-action rate limits). One **HIGH** finding, now fixed:

- **Auth brute-force limit was path-keyed and bypassable.** `ruleForPath` only
  classified `/login`/`/signup`/`/api/auth/*` as the strict `auth` rule (5/15min),
  but `signIn`/`signUp` are **Server Actions** dispatched by action-id, so an
  attacker could POST the login action to any public route (e.g. `/auth/google-linked`)
  where it fell under the `api` rule (60/min) — ~1000× more guesses. **Fix:** the
  auth actions now rate-limit **inside the action, keyed by client IP** (`lib/auth/
  actions.ts::authAttemptLimited`), independent of path. The middleware path rule
  stays as defense-in-depth. (This is the same in-action pattern `account.ts` uses.)

> Correction to §3: the middleware path rule does **not** by itself cover auth
> Server Actions (they don't POST to a fixed `/login` path). The authoritative
> 5/15-min auth limit is now the in-action IP-keyed one above.

## 10. What will likely cause vulnerabilities later (watch these)

- **The AI agent** doing actions on the user's behalf — prompt injection could make
  it take destructive/outward actions. Require confirmation for destructive/outward
  ops; scope it to the Action Layer; never expand its privileges beyond the user's.
- **Integration OAuth tokens** — broad scopes, refresh-token storage, token leakage
  in logs/errors. Request least-privilege scopes; encrypt; redact.
- **Cross-tenant references** via foreign keys (goal/habit ownership) — validate the
  referenced row belongs to `auth.uid()` server-side.
- **The nightly rollover job** — if it runs with service-role, a bug could corrupt
  points across users. Make it idempotent and user-scoped.
- **Static rendering + nonce CSP** — a new static route can silently break the CSP
  or reintroduce a weaker policy. Re-verify per route.
- **In-memory rate limiter** at scale — swap for a durable store before launch.

---

## 11. Pre-launch security checklist (must-do before public beta)

- [x] **Fix the §9b round-2 findings** — done in the P9 pass (§9c): cross-tenant FK
      triggers, XFF IP-keying, SSRF host-normalization + runtime IP re-check,
      `sanitizeText` bidi/zero-width, habit-cap race, middleware fail-closed, JSON depth.
- [ ] **Apply migration `0005_p9_hardening.sql`** to the live Supabase project (SQL editor).
- [ ] Re-run the multi-agent adversarial audit (independent verification of §9c fixes).
- [x] Apply migrations to a real Supabase project + **second-user RLS isolation test**
      (`scripts/rls-isolation.mjs`, 6/6 pass) — re-run after applying `0005`.
- [ ] Swap the rate-limit store to Upstash/Vercel KV.
- [ ] **Rotate the `service_role` key** (was pasted in chat during setup).
- [ ] Implement BYOK key encryption + server proxy with runtime IP re-check (§7).
- [ ] `npm audit` clean (currently 2 moderate in Next's bundled `postcss`, build-time
      only — re-evaluate on the next Next.js minor).
- [ ] Add auth-route protection + logout everywhere; verify session/cookie flags
      (httpOnly, Secure, SameSite) on the live domain.
- [ ] `next/font` migration (CBE-5); tighten `style-src`.
- [ ] Add CI checks: secret scanning (gitleaks), `npm audit`, lint rule blocking
      `@/lib/supabase/server` + `@/lib/security/*` imports from client components.
- [ ] Data export/delete path (privacy).
