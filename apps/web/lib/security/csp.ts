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
/**
 * Origins the app is served from when it runs inside a native wrapper (the
 * downloadable desktop app + the Android app — see MOBILE.md / POST_V1_ROADMAP
 * items 4 & 5). Both wrappers load the deployed https site in a system WebView,
 * so in the normal "remote URL" model the document origin is https://<domain>
 * and 'self' already covers same-origin API calls. These schemes are listed so
 * the app keeps working if a wrapper ever serves the shell from its own native
 * origin (Tauri's tauri://, Capacitor's capacitor://) and reaches back to the
 * app's API + Supabase from there.
 *
 * These are the app's OWN native origins — not arbitrary external hosts — so
 * unlike a *.supabase.co wildcard they do not widen the exfiltration surface.
 * `https://localhost` (Capacitor's Android bundled-assets scheme) is deliberately
 * omitted: our wrappers use `server.url` (remote model), so it isn't needed, and
 * keeping it out avoids granting page-origin fetch access to the user's loopback.
 * Add it here only if a wrapper is switched to bundled local assets.
 */
export const NATIVE_APP_ORIGINS = [
  "tauri://localhost", // Tauri desktop (macOS/Linux)
  "https://tauri.localhost", // Tauri desktop (Windows)
  "capacitor://localhost", // Capacitor (iOS scheme; inert but harmless on Android)
  "ionic://localhost", // legacy Capacitor/Ionic scheme
] as const;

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
    // 'self' covers the app's own API when the WebView loads the remote https
    // origin; the native schemes keep it working from a wrapper's own origin.
    `connect-src 'self' ${sb.http} ${sb.ws} ${NATIVE_APP_ORIGINS.join(" ")}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}
