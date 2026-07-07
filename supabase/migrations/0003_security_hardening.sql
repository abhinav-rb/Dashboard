-- 0003_security_hardening.sql
-- Security-pass hardening (SECURITY.md §6). Applies on top of 0001 + 0002.
--
-- 1) COLUMN-LEVEL PRIVILEGES on secret-bearing tables: RLS scopes *rows*, but the
--    owner's SELECT policy would still expose the encrypted token columns through
--    the auto-generated API (`select *`). Revoke table-level SELECT and grant back
--    only the safe columns — ciphertext never leaves the database via the API.
-- 2) GRANT-level defense-in-depth for server-authoritative tables: even if an RLS
--    policy is later added by mistake, anon/authenticated lack the privilege to
--    write daily_records / points_ledger.
-- 3) Pin function search_path (Supabase linter: mutable search_path is spoofable).

-- ---------- 1) secret-bearing tables: hide token ciphertext from the API ----------

revoke select, insert, update on table public.connected_sources from anon, authenticated;
grant select (id, user_id, provider, status, last_sync, meta, updated_at)
  on public.connected_sources to authenticated;
-- (DELETE stays granted + RLS-scoped: a user may disconnect a source.
--  INSERT/UPDATE happen only in server code via service_role, which bypasses RLS.)

revoke select, insert, update on table public.ai_credentials from anon, authenticated;
grant select (id, user_id, provider, model, base_url, status, last_verified_at, updated_at)
  on public.ai_credentials to authenticated;
-- api_key_enc is now unreadable AND unwritable through the client API.

-- ---------- 2) server-authoritative tables: revoke writes at the grant level ----------

revoke insert, update, delete on table public.daily_records from anon, authenticated;
revoke insert, update, delete on table public.points_ledger from anon, authenticated;

-- profiles: server-maintained scoring fields exist on this row, but the row also
-- holds user-editable prefs (display_name, timezone). Column-scope the UPDATE so
-- clients can NEVER write points/streak/held state, even though the RLS update
-- policy allows the row.
revoke update on table public.profiles from anon, authenticated;
grant update (display_name, timezone) on public.profiles to authenticated;

-- anon should read nothing user-scoped at all (RLS already blocks; belt+suspenders):
revoke select on table public.profiles from anon;
revoke select on table public.daily_records from anon;
revoke select on table public.points_ledger from anon;
revoke select on table public.connected_sources from anon;
revoke select on table public.ai_credentials from anon;

-- ---------- 3) pin search_path on functions ----------

alter function public.enforce_habit_cap() set search_path = public;
-- handle_new_user (0001) already sets search_path = public.
