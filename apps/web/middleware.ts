import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { buildCsp } from "@/lib/security/csp";

const isDev = process.env.NODE_ENV !== "production";

export async function middleware(request: NextRequest) {
  // ---- Rate limiting (SECURITY.md §3) — before any auth/session work.
  // Auth routes: 5 attempts / 15 min. API/mutations: 60/min. Pages: 300/min.
  const { limited, resetAt, rule } = await checkRateLimit(
    request.nextUrl.pathname,
    request.method,
    request.headers,
  );

  if (limited) {
    const retryAfterSec = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));
    return new NextResponse(
      JSON.stringify({ error: "rate_limited", message: "Too many requests. Try again later." }),
      {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": String(retryAfterSec),
          // Do NOT expose remaining-budget/rule to clients in prod — it hands a
          // credential-stuffing tool a precise pacing oracle (CBE-4).
          ...(isDev ? { "X-RateLimit-Rule": rule } : {}),
        },
      },
    );
  }

  // ---- Per-request CSP nonce (CBE-1). Next auto-applies it to its inline
  // scripts when the CSP is present on the request headers.
  const nonce = crypto.randomUUID();
  const csp = buildCsp(nonce, isDev);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("content-security-policy", csp);

  // ---- Session refresh (Supabase SSR pattern), carrying the nonce'd headers.
  // Fail CLOSED: if session refresh throws, don't crash the request without the
  // security headers — for protected routes, bounce to /login (SECURITY.md §9b).
  let response: NextResponse;
  try {
    response = await updateSession(request, requestHeaders);
  } catch {
    const path = request.nextUrl.pathname;
    const isPublic =
      path === "/login" ||
      path === "/signup" ||
      path.startsWith("/auth") ||
      path.startsWith("/api");
    if (isPublic) {
      response = NextResponse.next({ request: { headers: requestHeaders } });
    } else {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      response = NextResponse.redirect(url);
    }
  }
  response.headers.set("content-security-policy", csp);
  return response;
}

export const config = {
  // Exclude ONLY Next.js internals. Deliberately NO file-extension carve-outs:
  // a pattern like `.*\.png$` lets a crafted URL (POST /login.png) skip the
  // middleware and the rate limiter — verified during the security pass.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
