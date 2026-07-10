// SERVER-ONLY admin client. Uses the service-role key → BYPASSES RLS. Only for
// trusted server jobs (the nightly rollover). Never import into a Client Component,
// never expose the key. (SECURITY.md §2, CBE-3.)
import "server-only";
import { createClient } from "@supabase/supabase-js";

export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase admin env (URL + SERVICE_ROLE_KEY) not configured");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
