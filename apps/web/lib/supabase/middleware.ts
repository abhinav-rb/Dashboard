import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isPublicPath } from "@/lib/public-paths";

/**
 * Refreshes the Supabase auth session on every request and keeps the auth cookies
 * in sync (the standard @supabase/ssr Next.js pattern).
 *
 * No-ops when Supabase env vars are absent so the app still renders in the local
 * scaffold before a real Supabase project is connected. Once P2 wiring is live,
 * this is also where unauthenticated users get redirected to /login.
 */
export async function updateSession(request: NextRequest, requestHeaders?: Headers) {
  // When the caller supplies modified request headers (e.g. the CSP nonce), pass
  // them through so downstream (Next's script tags) can read them.
  const nextOpts = requestHeaders ? { request: { headers: requestHeaders } } : { request };
  let response = NextResponse.next(nextOpts);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return response; // no backend wired yet — pass through

  const supabase = createServerClient(url, anon, {
    cookieOptions: { secure: process.env.NODE_ENV === "production", sameSite: "lax" },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next(nextOpts);
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // Do not run logic between creating the client and getUser() (Supabase SSR
  // guidance) — this call is what refreshes the session token.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Route protection (P2): unauthenticated users may only reach public routes;
  // authenticated users are bounced away from login/signup.
  const path = request.nextUrl.pathname;
  // Public = auth routes, /api (self-guarded), and metadata/PWA assets.
  const isPublic = isPublicPath(path);
  if (!user && !isPublic) return redirectPreservingCookies(request, response, "/login");
  if (user && (path === "/login" || path === "/signup")) {
    return redirectPreservingCookies(request, response, "/");
  }

  // Land on the launch screen when opening the app. The root redirects to
  // /launch once per session — the `entered` session cookie is set on the first
  // authed page reached, so opening the app (web, or the desktop/Android shells,
  // which load "/") shows the launch screen, while the HOME tab and deep links
  // still go straight through afterwards. Signing in routes to /launch directly.
  const entered = Boolean(request.cookies.get("entered"));
  if (user && path === "/" && !entered) {
    return redirectPreservingCookies(request, response, "/launch");
  }
  if (user && !entered) {
    response.cookies.set("entered", "1", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      // No maxAge/expires → a session cookie: cleared when the browser or native
      // app fully closes, so the next open shows the launch screen again.
    });
  }

  return response;
}

/** Redirect while carrying over any session cookies set during the refresh above. */
function redirectPreservingCookies(request: NextRequest, from: NextResponse, pathname: string) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  const redirectRes = NextResponse.redirect(url);
  for (const c of from.cookies.getAll()) redirectRes.cookies.set(c);
  return redirectRes;
}
