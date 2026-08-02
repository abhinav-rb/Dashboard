# Going live on the web (Vercel) — owner runbook

Everything in the code is ready. This is the owner-only checklist to put SynapseOS
on the web. It reflects the production-readiness audit (2026-07-13). Do the steps in
order; each says why it matters.

## 0. Before you start — rotate the leaked key
- [ ] **Rotate the Supabase `service_role` key** (Supabase → Settings → API → regenerate).
      It was pasted in chat during setup. Use the new value everywhere below.

## 1. Provision the two prod services
- [ ] **Upstash Redis** (durable rate limiting; without it the 5-attempts/15-min auth
      limit is per-serverless-isolate and bypassable at scale). console.upstash.com →
      Create Database (Redis, free tier) → copy `UPSTASH_REDIS_REST_URL` + `_TOKEN`.
- [ ] **Vercel plan: Hobby (free) is fine.** The rollover cron runs **once daily**
      (`0 8 * * *`, within Hobby's cron cap). `settleDueDays` is idempotent catch-up —
      it freezes every completed day (up to each user's local "yesterday") whenever it
      runs, so a daily run settles all finished days correctly; calendar auto-sync
      gates on last-sync age (~20h), not a specific hour. Trade-off vs. Pro/hourly:
      "yesterday's" score can appear up to ~a day after local midnight instead of
      within the hour — fine for a daily app.

## 2. Create the Vercel project
- [ ] Import the GitHub repo. **Set Root Directory = `apps/web`** (critical — the
      monorepo's `vercel.json` + its cron live there; leaving it at repo root means the
      **cron never registers** and nightly rollover/calendar-sync silently never runs).
      Framework preset auto-detects Next.js.
- [ ] Pick ONE canonical host. If you add a custom domain, set it as primary and have
      the `*.vercel.app` URL redirect to it (so the runtime origin always matches the
      OAuth redirect URIs you register below).

## 3. Set env vars (Vercel → Settings → Environment Variables, Production)
> The four `NEXT_PUBLIC_*` values are **inlined at build time**, so they only take
> effect after a fresh rebuild (see §5). The rest are read at runtime.
- [ ] `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` — the minimum that
      un-breaks the "No session / add your Supabase keys" screen (Supabase → Settings →
      API → Project URL + anon/public key).
- [ ] `SUPABASE_SERVICE_ROLE_KEY` = the **rotated** key — **required, not optional.**
      The console shell (`ConsoleShell`) loads integration sources via the admin client,
      so without it every tab except HOME returns a 500 (there is no error boundary).
- [ ] `APP_ENCRYPTION_KEY` = a strong value **generated once and never changed**
      (rotating it makes every stored Google/Canvas/AI token undecryptable). Keep a
      backup in a secret manager.
- [ ] `CRON_SECRET` = fresh random (`openssl rand -hex 32`) — Vercel sends it as the
      cron Bearer token; unset ⇒ the cron endpoint 401s and does nothing.
- [ ] `NEXT_PUBLIC_SITE_URL` = your canonical `https://…` domain
- [ ] `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
- [ ] `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`

## 4. Point OAuth + Supabase at the prod domain
- [ ] **Google Cloud → Credentials → your OAuth client → Authorized redirect URIs**, add:
      `https://<domain>/api/integrations/google/callback` and
      `https://<domain>/api/integrations/google-health/callback` (plus the Supabase
      sign-in one below).
- [ ] **Supabase → Authentication → URL Configuration**: Site URL = `https://<domain>`;
      add `https://<domain>/**` to Redirect URLs.
- [ ] **Email-confirmation decision (Supabase → Authentication → Providers → Email).**
      "Confirm email" is ON by default, and Supabase's built-in email sender is throttled
      to a few messages/hour project-wide — so at real signup volume most confirmation
      emails are dropped and those users can never sign in (and `signIn` shows only the
      generic "Invalid email or password"). For launch, **either** turn "Confirm email"
      **OFF** (signup returns a session immediately → straight to HOME, no email) **or**
      keep it ON and configure a **custom SMTP** provider (Auth → Emails → SMTP).
- [ ] **Google sign-in button** (on /login and /signup) uses the **Supabase** Google
      provider — separate from the `GOOGLE_CLIENT_*` vars, which only power the
      Calendar/Health integrations. Either enable+configure it (Auth → Providers → Google,
      redirect URI `https://<project-ref>.supabase.co/auth/v1/callback`) or the button
      silently dead-ends. If you don't want Google login at launch, hide the button.
- [ ] (Google Health) enable the Google Health API + add the three
      `googlehealth.*.readonly` scopes to the consent screen (see V1_COMPLETION_PLAN Step 5).

## 4b. Apply DB migrations (once, on the prod Supabase project)
- [ ] In the Supabase SQL editor, run `supabase/migrations/0004_seed_default_habits.sql`,
      `0005_p9_hardening.sql`, and `0006_zero_start_points.sql` (idempotent, order-safe) if
      not already applied. Without 0004 a new user gets **0 habits** and can never open the
      score Gate (needs ≥5 done) → the app looks empty on first sign-in. Without 0006 new
      users start at demo points instead of 0. Verify by creating a fresh account: exactly
      5 seeded habits and `lifetime_points = 0`.

## 5. Deploy + verify
- [ ] **`NEXT_PUBLIC_*` are inlined at _build_ time — saving them in Settings changes
      nothing until a new build runs.** Trigger a clean rebuild: Deployments → ⋯ on the
      latest Production deploy → **Redeploy → uncheck "Use existing Build Cache"** (or push
      a commit to `main`). This is the exact cause of the "No session / add your Supabase
      keys" screen when the vars look set but the live bundle is stale.
- [ ] Confirm the apex `synapseos.bio` 308-redirects to the canonical `www` host (Vercel →
      Settings → Domains) so every visitor lands on the host that matches `NEXT_PUBLIC_SITE_URL`.
- [ ] Then verify on the live domain:
  - [ ] Sign up / sign in (email + Google). Cookies are `Secure; HttpOnly?…; SameSite=Lax`.
  - [ ] **Cron**: Project → Settings → Cron Jobs shows `/api/cron/rollover`. Hit it once:
        `curl -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/cron/rollover`
        → `{"ok":true,...}` (401 means CRON_SECRET mismatch).
  - [ ] Next morning: a settled day appears in `daily_records`, streak/rank advanced,
        TRACK heatmap filled.
  - [ ] Link Google Calendar (popup on desktop, full-page on mobile) → today's events
        appear on HOME.
  - [ ] `/manifest.webmanifest`, `/icon.svg`, `/robots.txt` load; install prompt works
        (Chrome desktop/Android → "Install SynapseOS").
  - [ ] `node --env-file=apps/web/.env.local scripts/rls-isolation.mjs` (against prod) → 6/6.

## 6. Optional hardening
- [ ] HSTS preload: add `; preload` to the header in `next.config.ts` and submit at
      hstspreload.org (only once every subdomain is HTTPS-only — hard to undo).
- [ ] CI secret-scanning: add a free `GITLEAKS_LICENSE` repo secret so the gitleaks
      job runs (private repos need it; the rest of CI runs regardless).
- [ ] `IMG_7824.HEIC` in git history — the repo is now **public**, so this personal photo
      is publicly downloadable (and may carry GPS/EXIF). Either make the repo private again
      or scrub it from history (`git filter-repo` / BFG + force-push). No longer "fine to leave".
