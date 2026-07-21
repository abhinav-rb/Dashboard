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
 * Google OAuth callback. Verifies the CSRF `state` cookie, binds the tokens to
 * the CURRENT SESSION USER (never anything from the query), exchanges the code,
 * stores the encrypted tokens in connected_sources, then redirects the popup to
 * a tiny self-closing page. Tokens never reach the client.
 */
export async function GET(request: Request) {
  const { origin, searchParams } = new URL(request.url);
  // Always clear the single-use state cookie on every exit path.
  const done = (status: string, reason?: string) => {
    const res = NextResponse.redirect(`${origin}/auth/google-linked?status=${status}&provider=google-calendar${reason ? `&reason=${reason}` : ""}`);
    res.cookies.set("g_oauth_state", "", { path: "/api/integrations/google", maxAge: 0 });
    return res;
  };

  // User cancelled / Google returned an error.
  if (searchParams.get("error")) return done("error", "denied");

  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const jar = await cookies();
  const saved = jar.get("g_oauth_state")?.value;

  // Double-submit: the query state must equal the cookie we set at start.
  if (!code || !state || !saved || saved !== state) return done("error", "state");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return done("error", "auth");

  // Bind check: the state must have been issued to THIS user. Rejects an injected
  // cookie/state minted for a different account (account-linking CSRF).
  if (!verifyOAuthState(state, user.id)) return done("error", "state");

  const redirectUri = `${await siteUrl()}/api/integrations/google/callback`;
  let tokens;
  try {
    tokens = await exchangeCodeForTokens(code, redirectUri);
  } catch {
    return done("error", "exchange");
  }

  const record: Record<string, unknown> = {
    user_id: user.id,
    provider: "google-calendar",
    status: "connected",
    access_token_enc: encryptSecret(tokens.access_token),
    meta: {
      email: decodeIdTokenEmail(tokens.id_token),
      scope: tokens.scope ?? "",
      expires_at: Date.now() + tokens.expires_in * 1000,
    },
    updated_at: new Date().toISOString(),
  };
  // Only overwrite the refresh token when Google actually returned one, so a
  // re-link that omits it doesn't wipe the stored token.
  if (tokens.refresh_token) record.refresh_token_enc = encryptSecret(tokens.refresh_token);

  const admin = createAdminClient();
  const { error } = await admin.from("connected_sources").upsert(record, { onConflict: "user_id,provider" });
  // supabase-js resolves (doesn't throw) on DB errors — check, so we never report
  // "connected" when the token write actually failed.
  if (error) return done("error", "store");

  return done("connected");
}
