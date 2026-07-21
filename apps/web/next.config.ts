import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

// Content-Security-Policy is emitted per-request (with a nonce) in middleware.ts
// — see lib/security/csp.ts. The static headers below apply to every response.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  // HSTS: only meaningful over HTTPS (production). 1 year + subdomains. (Add
  // `; preload` and submit to hstspreload.org once you're sure every subdomain
  // is HTTPS-only — it's hard to undo.)
  ...(isDev
    ? []
    : [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  // Transpile the local TS workspace packages (no separate build step needed).
  transpilePackages: [
    "@dashboard/config",
    "@dashboard/engine",
    "@dashboard/types",
    "@dashboard/ui",
  ],
  reactStrictMode: true,
  // Never expose source maps in production browsers.
  productionBrowserSourceMaps: false,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
