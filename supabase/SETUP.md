# Backend setup — cloud Supabase (P2)

Follow these once. Keys go in `apps/web/.env.local` (git-ignored) — never commit or
paste them in chat.

## 1. Create the project
1. Go to <https://supabase.com/dashboard> → **New project**. Pick a region + a strong
   DB password (save it).
2. When it's ready: **Project Settings → API**. Copy:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **anon public** key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **service_role** key (secret!) → `SUPABASE_SERVICE_ROLE_KEY`

## 2. Create `apps/web/.env.local`
```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...          # anon public
NEXT_PUBLIC_SITE_URL=http://localhost:3000
SUPABASE_SERVICE_ROLE_KEY=eyJ...              # service_role — server only, keep secret
```

## 3. Apply the schema
**Easiest (no CLI):** open **SQL Editor** in the dashboard and run each migration in
order, top to bottom:
1. `supabase/migrations/0001_profiles.sql`
2. `supabase/migrations/0002_core_schema.sql`
3. `supabase/migrations/0003_security_hardening.sql`

**Or via CLI:**
```bash
npm i -g supabase
supabase link --project-ref YOUR-REF
supabase db push
```

## 4. Enable auth providers
- **Auth → Providers → Email**: on (turn "Confirm email" on or off as you prefer).
- **Auth → Providers → Google**: add your Google OAuth **Client ID/Secret**
  (from Google Cloud Console) and set the authorized redirect to
  `https://YOUR-REF.supabase.co/auth/v1/callback`.
- **Auth → URL Configuration**: Site URL `http://localhost:3000`; add
  `http://localhost:3000/**` to redirect URLs.

## 5. Verify
```bash
# from the repo root:
npm run dev --workspace web          # sign up / sign in should now work at /login

# RLS isolation test (creates 2 throwaway users, asserts cross-tenant isolation,
# then deletes them). Uses the service_role key from .env.local:
node --env-file=apps/web/.env.local scripts/rls-isolation.mjs
```
Expected: `ALL RLS ISOLATION CHECKS PASSED`.

## 6. Generate typed DB client (optional, recommended)
```bash
supabase gen types typescript --project-id YOUR-REF > apps/web/lib/supabase/database.types.ts
```
Then parameterize the clients with `createBrowserClient<Database>(...)`.

> Security note: this is a hosted DB — still pre-hardening. Work through the
> SECURITY.md §9b findings + §11 checklist before any public/beta exposure.
