import type { CapacitorConfig } from "@capacitor/cli";

/**
 * SynapseOS is server-rendered (auth, Server Actions, API routes, a nightly
 * cron) and cannot be static-exported into a native bundle, so the Android app
 * is a thin native shell that loads the deployed console — the same "load the
 * live URL" model as the desktop (Tauri) app. See MOBILE.md + POST_V1_ROADMAP #4.
 *
 * `webDir` (./www) is a required placeholder; at runtime `server.url` wins and
 * the WebView shows the live site instead.
 */
const config: CapacitorConfig = {
  appId: "com.synapseos.app",
  appName: "SynapseOS",
  webDir: "www",
  server: {
    url: "https://www.synapseos.bio",
    androidScheme: "https",
    // Keep ONLY the app's own host inside the WebView; every other host opens in
    // the system browser. Deliberately NOT `*.supabase.co` — a Supabase wildcard
    // would let any tenant's project load in-app (the same multi-tenant exfil
    // risk SECURITY.md/CBE-2 rejected for connect-src). Email/password auth is
    // fetch-based (governed by CSP, not navigation), so it's unaffected; Google
    // OAuth is blocked in embedded WebViews and now correctly leaves for the
    // system browser, returning via a deep link (see README → "Google sign-in").
    allowNavigation: ["synapseos.bio", "www.synapseos.bio"],
  },
  android: {
    backgroundColor: "#04050a",
  },
};

export default config;
