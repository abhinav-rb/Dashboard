import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/auth/schema";

/**
 * OAuth / email-confirmation callback. Exchanges the code for a session, then
 * redirects to `next` — which is validated by safeNext() to block open redirects.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  // Default post-auth destination is the launch screen (press play → dashboard);
  // an explicit ?next is still honored (and open-redirect-guarded by safeNext).
  const rawNext = searchParams.get("next");
  const next = rawNext ? safeNext(rawNext) : "/launch";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }

  return NextResponse.redirect(`${origin}/login?error=auth`);
}
