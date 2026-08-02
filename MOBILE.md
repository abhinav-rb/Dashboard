# iOS / Android app — strategy & runbook

SynapseOS is a server-rendered Next.js app (auth, Server Actions, API routes, an
hourly cron). It **cannot** be static-exported into a native bundle, so the mobile
story is: **ship the deployed web app inside a thin native shell** (or install it as
a PWA). Three tiers, cheapest → most native:

## Tier 0 — PWA (done, free, zero stores)
The web build is now an **installable PWA** (manifest, icons, theme-color, standalone
display, apple-web-app meta — all landed). Once deployed (DEPLOY.md), users:
- **Android/Chrome/Edge:** menu → "Install SynapseOS" → real home-screen app.
- **iOS Safari:** Share → "Add to Home Screen" → fullscreen standalone with the icon.

This satisfies "an app version" for most personal use with **no App Store, no fee, no
build pipeline**. Recommended first step. Limitation: no App Store presence, and iOS
PWAs have background/notification limits.

## Tier 1 — Capacitor wrapper (recommended for the App Store / Play Store)
[Capacitor](https://capacitorjs.com) wraps the **deployed URL** in a native iOS/Android
shell you submit to the stores. Least effort for a server-rendered app; large plugin
ecosystem (incl. push, Apple Health via a HealthKit plugin later).

Owner needs: a Mac + Xcode (iOS), Android Studio (Android), an **Apple Developer
account ($99/yr)** for the App Store, a **Google Play account ($25 once)**.

Sketch (after web deploy):
```
npm i -D @capacitor/cli && npm i @capacitor/core
npx cap init SynapseOS com.synapseos.app --web-dir=.next   # config: server.url = https://<domain>
npx cap add ios && npx cap add android
npx cap open ios   # / android → build + submit
```
Key: set `server.url` to the deployed domain so the shell loads the live app.

## Tier 2 — Tauri v2 mobile (already scaffolded for desktop)
`apps/desktop/` has a Tauri v2 shell; Tauri v2 also targets iOS/Android and reuses it.
Smaller binaries, Rust toolchain required. Same "load the deployed URL" model. Good if
you also want the desktop app; heavier setup than Capacitor.

## What already works for native (done in the web app)
The **OAuth redirect fallback** we added is exactly what native webviews need: Google
rejects OAuth inside embedded webviews, and `window.open` popups don't work there — the
flow now falls back to a **top-level redirect** and returns to `/account`. In the native
wrapper, route that redirect through the **system browser** (ASWebAuthenticationSession
on iOS / Chrome Custom Tabs on Android) with a universal-link/custom-scheme return.

## Native shells — status
Both wrappers are scaffolded to the edge of the toolchain and load the deployed
console (`https://www.synapseos.bio`):
- **Desktop (Tauri v2):** [apps/desktop/](apps/desktop) — branded loading/offline
  shell, prod URL, icon source ready. Owner runs Rust + `cargo tauri build`.
- **Android (Capacitor):** [apps/mobile/](apps/mobile) — `capacitor.config.ts`,
  deps, placeholder `www/`, icons ready. Owner runs Android Studio + `cap add android`.

## Pre-wrapper checklist (before Tier 1/2)
- [x] OAuth uses a redirect flow (not popup-only) — done.
- [x] Installable manifest + icons — done. SVG **plus** dedicated PNGs incl. a
      512×512 **maskable** icon (`apps/web/public/icons/`), wired into the manifest;
      1024×1024 source for native icon generation in `assets/branding/`.
- [x] **CSP `connect-src` for the native origin** — done. `lib/security/csp.ts`
      lists the `tauri://` + `capacitor://` origins (guarded by `csp.test.ts`). The
      remote-URL model means `'self'` already covers the app's own API; these keep
      it working if a wrapper serves the shell from its own origin.
- [ ] **Apple Health** (Phase 3): a native HealthKit plugin pushing into the same
      `health_metrics` API — device-only, so it only exists in the native app.
- [ ] Deep-link / universal-link setup for the OAuth return in the native shell —
      the one remaining native step for **Google sign-in on Android** (email/password
      works today). See [apps/mobile/README.md](apps/mobile/README.md).

## Recommendation
Deploy the web app (DEPLOY.md) → **use/share the PWA** immediately → add a **Capacitor**
wrapper when you want store presence and native APIs (Apple Health, push).
