import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/site-url";
import { buildConsentUrl, GOOGLE_HEALTH_SCOPES } from "@/lib/integrations/google-oauth";
import { googleClientId } from "@/lib/integrations/google";
import { signOAuthState } from "@/lib/integrations/oauth-state";

export const runtime = "nodejs";

/**
 * Begins the per-user Google Health OAuth flow (same shared Cloud OAuth app as
 * Calendar, but Health scopes). HMAC-bound state cookie for CSRF, then redirects
 * the popup to Google's consent screen.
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

  const state = signOAuthState(user.id);
  const redirectUri = `${await siteUrl()}/api/integrations/google-health/callback`;
  const res = NextResponse.redirect(buildConsentUrl({ clientId, redirectUri, state, scopes: GOOGLE_HEALTH_SCOPES }));
  res.cookies.set("gh_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/integrations/google-health",
    maxAge: 600,
  });
  return res;
}
