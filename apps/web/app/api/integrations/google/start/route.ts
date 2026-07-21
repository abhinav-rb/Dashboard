import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/site-url";
import { buildConsentUrl } from "@/lib/integrations/google-oauth";
import { googleClientId } from "@/lib/integrations/google";
import { signOAuthState } from "@/lib/integrations/oauth-state";

// Uses node:dns (SSRF re-check downstream) + node crypto for state.
export const runtime = "nodejs";

/**
 * Begins the per-user Google Calendar OAuth flow (any signed-in user, one shared
 * Cloud OAuth app). Sets a short-lived, path-scoped, httpOnly `state` cookie for
 * CSRF protection, then redirects the popup to Google's consent screen.
 */
export async function GET(request: Request) {
  const { origin } = new URL(request.url);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(`${origin}/login`);

  let clientId: string;
  try {
    clientId = googleClientId();
  } catch {
    return NextResponse.redirect(`${origin}/auth/google-linked?status=error&reason=not_configured`);
  }

  // State is HMAC-bound to this user, so the callback can reject a state that was
  // not issued to the session completing it (account-linking CSRF defense).
  const state = signOAuthState(user.id);
  const redirectUri = `${await siteUrl()}/api/integrations/google/callback`;
  const res = NextResponse.redirect(buildConsentUrl({ clientId, redirectUri, state }));
  res.cookies.set("g_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax", // sent on the top-level GET redirect back from Google
    secure: process.env.NODE_ENV === "production",
    path: "/api/integrations/google",
    maxAge: 600,
  });
  return res;
}
