/**
 * Paths reachable WITHOUT authentication (no /login redirect). Auth routes, /api
 * (self-guarded), and the public metadata/PWA assets — the manifest, robots, and
 * icons must be fetchable while logged out (crawlers, the install prompt, and the
 * favicon on the login page itself send no cookies). These still pass through the
 * middleware matcher, so rate-limiting + CSP continue to apply — we only skip the
 * auth redirect. Do NOT instead carve file extensions out of the matcher: that
 * reintroduces the `POST /login.png` rate-limit bypass.
 */
export function isPublicPath(pathname: string): boolean {
  if (pathname === "/login" || pathname === "/signup" || pathname.startsWith("/auth") || pathname.startsWith("/api")) {
    return true;
  }
  return (
    pathname === "/manifest.webmanifest" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    pathname === "/favicon.ico" ||
    pathname.startsWith("/icon") || // /icon, /icon.svg, /icon-192.png …
    pathname.startsWith("/apple-icon") ||
    pathname.startsWith("/opengraph-image")
  );
}
