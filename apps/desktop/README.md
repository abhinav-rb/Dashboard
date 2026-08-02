# Desktop app (Tauri v2) — POST_V1_ROADMAP #5

The web app is **server-rendered** (auth, Server Actions, API routes, a nightly
cron), so it can't be static-exported into the app bundle. The desktop app is
therefore a **thin native shell that loads the deployed console** — the same
"load the live URL" model as the Android app. One codebase, a native installable
window (`.dmg` / `.msi` / `.AppImage`).

Everything that can be done without a Rust toolchain is done: the Tauri v2 config,
a branded loading/offline shell pointed at the production URL, and a 1024×1024
icon source. The remaining steps need **Rust + the Tauri CLI**, so they run on the
owner's machine.

> **Not compiled in this repo's build environment** (no Rust toolchain here).

## What's in this folder
- `tauri.conf.json` — Tauri v2 config: window (1440×900, dark, centered), bundle
  metadata, `frontendDist: ../shell`, `devUrl: http://localhost:3000`.
- `shell/index.html` — the production shell. Shows a branded HUD loader, pre-flight
  checks reachability, redirects to `https://www.synapseos.bio`, and shows a
  **Reconnect** panel when offline (auto-retries when the network returns).

## Prerequisites (owner) — see V1_COMPLETION_PLAN Guide E
- **Rust** — https://rustup.rs
- **Tauri CLI** — `cargo install tauri-cli --version "^2"` (or `npm i -D @tauri-apps/cli`)
- Platform deps: macOS → Xcode CLT; Windows → WebView2 + MSVC; Linux → webkit2gtk.
  https://tauri.app/start/prerequisites/

## One-time setup
```bash
cd apps/desktop
# scaffold the Rust side (src-tauri/) using the provided config:
npm create tauri-app@latest -- --template vanilla   # or: cargo tauri init
# then replace the generated src-tauri/tauri.conf.json with ./tauri.conf.json here.
```

### Icons
Generate the full Tauri icon set (`.icns`, `.ico`, PNGs) from the prepared source:
```bash
cd apps/desktop
cargo tauri icon ../../assets/branding/icon-source-1024.png   # → src-tauri/icons/
```
This produces exactly the files `tauri.conf.json → bundle.icon` references.

## Dev
`devUrl` points the WebView straight at the Next dev server, so the shell page is
only used by production builds.
```bash
# 1) run the web app (from repo root)
npm run dev --workspace web        # serves http://localhost:3000
# 2) run the desktop shell against it
cd apps/desktop && cargo tauri dev
```

## Production build
`shell/index.html` already targets `https://www.synapseos.bio` — change `APP_URL`
there if you deploy under a different domain, then:
```bash
cd apps/desktop && cargo tauri build      # → .dmg / .msi / .AppImage
```

## Notes
- **CSP.** `app.security.csp` is `null` on purpose: the shell is trusted local
  content (a loader + redirect, no user input), and once it navigates to the
  console the app enforces its own strict per-request CSP — which now lists the
  `tauri://` origins in `connect-src` (see [lib/security/csp.ts](../web/lib/security/csp.ts)).
- **Auth** works out of the box (the platform WebView keeps cookies). Google
  sign-in via a system-browser redirect returns to `/account` as on the web.

## CI (later)
Build per-OS binaries with `tauri-apps/tauri-action` in GitHub Actions on tag push;
code-sign + notarize for macOS/Windows (owner decision — needs an Apple Developer
account / Windows cert; unsigned local builds run fine for personal use).
