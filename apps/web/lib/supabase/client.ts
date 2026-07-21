import { createBrowserClient } from "@supabase/ssr";

/**
 * Browser-side Supabase client (uses the RLS-guarded anon key). Safe for use in
 * Client Components. All row access is still enforced by RLS on the server.
 */
export function createClient() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookieOptions: { secure: process.env.NODE_ENV === "production", sameSite: "lax" },
  });
}
