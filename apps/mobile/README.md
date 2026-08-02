# Android app (Capacitor) — POST_V1_ROADMAP #4

SynapseOS is **server-rendered** (auth, Server Actions, API routes, a nightly
cron), so it can't be static-exported into a native bundle. The Android app is a
thin **native shell that loads the deployed console** (`https://www.synapseos.bio`)
via Capacitor `server.url` — the same "load the live URL" model as the desktop
app. One codebase, a real Play Store app.

Everything that can be done without an Android toolchain is done: the Capacitor
config, the placeholder `www/`, the deps, and the app icons. The remaining steps
need **Android Studio** (and, to ship, a **Google Play account — $25 one-time**),
so they're run on the owner's machine.

## What's in this folder
- `capacitor.config.ts` — appId `com.synapseos.app`, `server.url` → the live site,
  `androidScheme: https`, dark background, navigation allow-list.
- `www/index.html` — required placeholder web dir (unused at runtime; `server.url` wins).
- `package.json` — Capacitor 8 (`core` + `android` + `cli`). Self-contained: this is
  **not** part of the root npm workspace, so its deps never touch the web build/CI.

## Prerequisites (owner)
- **Android Studio** (bundles the Android SDK + a JDK 21 build runtime) —
  https://developer.android.com/studio
- A **Google Play Developer account** ($25 one-time) — only needed to publish.
- Node 20+ (already have it).

## One-time setup
```bash
cd apps/mobile
npm install                 # Capacitor CLI + core + android platform
npx cap add android         # generates the native ./android Gradle project
```

### App icons (adaptive launcher icon)
A ready 1024×1024 maskable source lives at `assets/branding/icon-maskable-1024.png`.
Generate the full Android icon set from it:
```bash
# from apps/mobile, after `cap add android`
npm i -D @capacitor/assets
npx capacitor-assets generate --android \
  --iconBackgroundColor '#04050a' \
  --assetPath ../../assets/branding/icon-maskable-1024.png
```
(Or set the adaptive icon by hand in Android Studio → `res/mipmap-*`.)

## Dev / run on a device or emulator
```bash
# Point the shell at your LOCAL web server while iterating (optional):
#   in capacitor.config.ts set server.url = "http://10.0.2.2:3000" (emulator→host)
#   and run the web app:  npm run dev --workspace web   (from repo root)
npx cap run android         # builds + launches on the selected device/emulator
# or open the IDE and press Run:
npx cap open android
```
Leaving `server.url` at the production URL is fine too — the shell just loads the
live console.

## Build a release (owner, in Android Studio)
1. `npx cap open android` → Android Studio.
2. **Build → Generate Signed Bundle / APK → Android App Bundle (.aab)** for the Play
   Store (or APK for sideloading). Create/keep an upload keystore — **back it up**;
   losing it blocks future updates.
3. Bump `versionCode`/`versionName` in `android/app/build.gradle` per release.
4. Upload the `.aab` in the Play Console → internal testing → production.

## Google sign-in on Android ⚠️ one native step remains
Email/password auth works in the WebView today. **Google OAuth does not** — Google
blocks OAuth inside embedded WebViews (`disallowed_useragent`). Because
`allowNavigation` is scoped to the app's own host, the Google/Supabase redirect
already leaves for the **system browser** (the right place for it) — so what's left
is only the return trip:
1. Register a deep link / App Link (an `intent-filter` on a `com.synapseos.app://`
   custom scheme, or an `https` App Link) so the OAuth redirect lands back in the app.
2. Point Supabase's Google redirect + the app's post-login redirect at that return
   URL. (Optionally drive the outbound leg explicitly with `@capacitor/browser` /
   Chrome Custom Tabs for a tighter UX.)

Until then, **hide or disable the "Continue with Google" button in the Android
build**, or users hit a dead end. Email/password + the already-connected
integrations are fully functional. (Flagged in [MOBILE.md](../../MOBILE.md) and
POST_V1_ROADMAP #4.)

## Notes
- `connect-src` in [lib/security/csp.ts](../web/lib/security/csp.ts) already lists
  the native origins, so the console runs under its normal strict CSP inside the shell.
- `./android` is git-ignored by default — commit it once you've added signing config
  and store metadata so releases are reproducible.
