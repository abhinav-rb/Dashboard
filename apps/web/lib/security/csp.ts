/**
 * Content-Security-Policy builder (SECURITY.md §5).
 *
 * Production uses a PER-REQUEST NONCE + 'strict-dynamic' instead of
 * 'unsafe-inline' for scripts — so an injected inline <script> is blocked even if
 * an output-encoding bug ever lands (CBE-1). Next.js App Router auto-applies the
 * nonce to its own inline hydration scripts when it sees the CSP on the request
 * headers (that wiring lives in middleware.ts).
 *
 * connect-src is pinned to the exact Supabase origin from env when available,
 * rather than the multi-tenant wildcard *.supabase.co which would whitelist an
 * attacker's own Supabase project as an exfiltration endpoint (CBE-2).
 */
export function supabaseOrigins(): { http: string; ws: string } {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (raw) {
    try {
      const u = new URL(raw);
      return { http: u.origin, ws: `wss://${u.host}` };
    } catch {
      /* fall through to wildcard */
    }
  }
  // No project wired yet (local scaffold): permissive fallback so dev works.
  return { http: "https://*.supabase.co", ws: "wss://*.supabase.co" };
}

export function buildCsp(nonce: string, isDev: boolean): string {
  const sb = supabaseOrigins();
  const scriptSrc = isDev
    ? "'self' 'unsafe-eval' 'unsafe-inline'" // Fast Refresh needs both — DEV ONLY
    : `'self' 'nonce-${nonce}' 'strict-dynamic'`;

  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    // style-src keeps 'unsafe-inline': the HUD theme is inline-style heavy. Fonts
    // are now self-hosted (next/font), so no Google Fonts origins are needed —
    // both the font CSS and the woff2 files are served from 'self'.
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data: blob:",
    `connect-src 'self' ${sb.http} ${sb.ws}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}
