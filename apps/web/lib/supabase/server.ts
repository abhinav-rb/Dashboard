// Hard build-time guard: importing this module into a Client Component fails the
// build, so server-only Supabase logic can never be bundled to the browser (CBE-3).
// Apply the same guard to every future module touching SUPABASE_SERVICE_ROLE_KEY,
// APP_ENCRYPTION_KEY, or user AI credentials.
import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Server-side Supabase client for Server Components, Route Handlers, and Server
 * Actions. Reads and refreshes the auth session through cookies (Next 15's async
 * `cookies()`). Never use the service-role key here — this is the user-scoped,
 * RLS-enforced client.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      // Secure over HTTPS in prod (the default @supabase/ssr options omit it).
      cookieOptions: { secure: process.env.NODE_ENV === "production", sameSite: "lax" },
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Called from a Server Component with read-only cookies — the
            // middleware refreshes the session instead. Safe to ignore.
          }
        },
      },
    },
  );
}
