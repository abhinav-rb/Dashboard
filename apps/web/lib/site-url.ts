import "server-only";
import { headers } from "next/headers";

/**
 * The canonical site origin (no trailing slash). Preferred order:
 *   1. NEXT_PUBLIC_SITE_URL — the fixed canonical domain (set this in prod).
 *   2. VERCEL_PROJECT_PRODUCTION_URL — Vercel's stable production host.
 *   3. the request Origin header — dev / single-host.
 *   4. localhost fallback.
 *
 * Used to build OAuth redirect_uri / emailRedirectTo so they stay STABLE across
 * preview deploys and dual-host (vercel.app + custom domain) — otherwise a
 * request-origin-derived redirect_uri won't match what's registered with Google
 * / Supabase and the flow fails with redirect_uri_mismatch.
 */
export async function siteUrl(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "");
  // Ignore a localhost value in production. NEXT_PUBLIC_SITE_URL=http://localhost:3000
  // is correct for local dev, but it's easy to copy that whole .env.local into the
  // hosting provider — which then sends OAuth redirect_uri / emailRedirectTo to a host
  // the visitor's browser can't reach ("localhost refused to connect"). Fall through to
  // the stable production host instead of trusting a localhost override in prod.
  const isLocal = configured ? /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(configured) : false;
  if (configured && !(process.env.NODE_ENV === "production" && isLocal)) return configured;
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercel) return `https://${vercel}`;
  const origin = (await headers()).get("origin");
  if (origin) return origin.replace(/\/+$/, "");
  return "http://localhost:3000";
}
