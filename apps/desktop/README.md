# Desktop app (Tauri v2) — P8

The web app is **server-rendered** (auth, Server Actions, API routes), so it can't be
static-exported into the app bundle. The desktop app is therefore a **thin native
shell that loads the running web app** — `http://localhost:3000` in dev, your Vercel
URL in production. One codebase, a native installable window.

> **Not compiled in this repo's build environment** (no Rust toolchain here). The
> config below is ready; you generate the Rust side with the Tauri CLI and build on a
> machine with Rust installed.

## Prerequisites
- **Rust** — https://rustup.rs
- **Tauri CLI** — `cargo install tauri-cli --version "^2"` (or `npm i -D @tauri-apps/cli`)
- Platform deps: macOS → Xcode CLT; Windows → WebView2 + MSVC; Linux → webkit2gtk. See
  https://tauri.app/start/prerequisites/

## One-time setup
```bash
cd apps/desktop
# scaffold the Rust side (src-tauri/) using the provided config:
npm create tauri-app@latest -- --template vanilla   # or: cargo tauri init
# then replace the generated src-tauri/tauri.conf.json with ./tauri.conf.json here,
# and drop your app icons into src-tauri/icons/.
```

## Dev
```bash
# 1) run the web app (from repo root)
npm run dev --workspace web        # serves http://localhost:3000
# 2) run the desktop shell against it
cd apps/desktop && cargo tauri dev
```

## Production build
Point the shell at your deployed URL, then build signed binaries:
```bash
# edit shell/index.html (or tauri.conf.json window url) → your Vercel URL
cd apps/desktop && cargo tauri build      # → .dmg / .msi / .AppImage
```

## How the shell loads the app
`shell/index.html` immediately redirects the Tauri WebView to the app URL
(`APP_URL`). Swap that constant for your deployed URL before a production build.
The iOS app (Phase 3) can reuse this same shell via Tauri v2 mobile, or be a native
SwiftUI client hitting the same Supabase API.

## CI (later)
Build per-OS binaries with `tauri-apps/tauri-action` in GitHub Actions on tag push;
code-sign + notarize for macOS/Windows.
