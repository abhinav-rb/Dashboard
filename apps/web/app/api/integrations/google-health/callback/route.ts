import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/site-url";
import { createAdminClient } from "@/lib/supabase/admin";
import { encryptSecret } from "@/lib/crypto";
import { decodeIdTokenEmail } from "@/lib/integrations/google-oauth";
import { exchangeCodeForTokens } from "@/lib/integrations/google";
import { verifyOAuthState } from "@/lib/integrations/oauth-state";

export const runtime = "nodejs";

/**
 * Google Health OAuth callback. Same security shape as the Calendar callback:
 * CSRF state cookie + HMAC bind to the session user; tokens encrypted, stored
 * under provider google-health, never returned to the client.
 */
export async function GET(request: Request) {
  const { origin, searchParams } = new URL(request.url);
  const done = (status: string, reason?: string) => {
    const res = NextResponse.redirect(`${origin}/auth/google-linked?status=${status}&provider=google-health${reason ? `&reason=${reason}` : ""}`);
    res.cookies.set("gh_oauth_state", "", { path: "/api/integrations/google-health", maxAge: 0 });
    return res;
  };

  if (searchParams.get("error")) return done("error", "denied");

  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const jar = await cookies();
  const saved = jar.get("gh_oauth_state")?.value;
  if (!code || !state || !saved || saved !== state) return done("error", "state");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return done("error", "auth");
  if (!verifyOAuthState(state, user.id)) return done("error", "state");

  const redirectUri = `${await siteUrl()}/api/integrations/google-health/callback`;
  let tokens;
  try {
    tokens = await exchangeCodeForTokens(code, redirectUri);
  } catch {
    return done("error", "exchange");
  }

  const record: Record<string, unknown> = {
    user_id: user.id,
    provider: "google-health",
    status: "connected",
    access_token_enc: encryptSecret(tokens.access_token),
    meta: {
      email: decodeIdTokenEmail(tokens.id_token),
      scope: tokens.scope ?? "",
      expires_at: Date.now() + tokens.expires_in * 1000,
    },
    updated_at: new Date().toISOString(),
  };
  if (tokens.refresh_token) record.refresh_token_enc = encryptSecret(tokens.refresh_token);

  const admin = createAdminClient();
  const { error } = await admin.from("connected_sources").upsert(record, { onConflict: "user_id,provider" });
  if (error) return done("error", "store");

  return done("connected");
}
