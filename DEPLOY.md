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
- [ ] `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- [ ] `SUPABASE_SERVICE_ROLE_KEY` = the **rotated** key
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
      add `https://<domain>/**` to Redirect URLs. Confirm the Google provider is enabled.
- [ ] (Google Health) enable the Google Health API + add the three
      `googlehealth.*.readonly` scopes to the consent screen (see V1_COMPLETION_PLAN Step 5).

## 5. Deploy + verify
- [ ] Deploy. Then verify on the live domain:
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
- [ ] `IMG_7824.HEIC` in git history — rewrite if you care (private repo; fine to leave).
