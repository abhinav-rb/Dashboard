# Security Guide & Handoff — Daily Dashboard

> For everyone building this app. Read this before writing code that touches auth,
> user data, secrets, external services, or the AI. Last updated: 2026-07-07.
>
> Status: **pre-beta.** Core security infrastructure is in place and verified; a
> full external audit + pen-test is still required before public launch (§11).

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

- [ ] Re-run the **full audit** — the 5 lenses that didn't finish: secrets, SQL/RLS,
      middleware/headers, validation/SSRF (esp. IP-encoding & IPv4-mapped-IPv6 SSRF
      bypasses), supply-chain.
- [ ] Apply migrations to a real Supabase project and **write a second-user RLS
      isolation test** that proves cross-tenant read/write fails.
- [ ] Swap the rate-limit store to Upstash/Vercel KV.
- [ ] Implement BYOK key encryption + server proxy with runtime IP re-check (§7).
- [ ] `npm audit` clean (currently 2 moderate in Next's bundled `postcss`, build-time
      only — re-evaluate on the next Next.js minor).
- [ ] Add auth-route protection + logout everywhere; verify session/cookie flags
      (httpOnly, Secure, SameSite) on the live domain.
- [ ] `next/font` migration (CBE-5); tighten `style-src`.
- [ ] Add CI checks: secret scanning (gitleaks), `npm audit`, lint rule blocking
      `@/lib/supabase/server` + `@/lib/security/*` imports from client components.
- [ ] Data export/delete path (privacy).
