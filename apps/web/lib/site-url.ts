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
  if (configured) return configured;
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercel) return `https://${vercel}`;
  const origin = (await headers()).get("origin");
  if (origin) return origin.replace(/\/+$/, "");
  return "http://localhost:3000";
}
