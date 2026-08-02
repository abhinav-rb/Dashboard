import { describe, it, expect } from "vitest";
import { buildCsp, NATIVE_APP_ORIGINS } from "../csp";

// Pull a named directive's value out of a full CSP string.
function directive(csp: string, name: string): string {
  const m = csp.match(new RegExp(`(?:^|; )${name} ([^;]*)`));
  if (!m || m[1] === undefined) throw new Error(`no ${name} directive found`);
  return m[1].trim();
}

describe("buildCsp", () => {
  it("keeps script-src strict in production (nonce + strict-dynamic, no unsafe-inline)", () => {
    const csp = buildCsp("abc123", false);
    expect(directive(csp, "script-src")).toBe("'self' 'nonce-abc123' 'strict-dynamic'");
    expect(csp).toContain("upgrade-insecure-requests");
  });

  it("loosens script-src in dev for Fast Refresh only", () => {
    const csp = buildCsp("abc123", true);
    expect(directive(csp, "script-src")).toBe("'self' 'unsafe-eval' 'unsafe-inline'");
    expect(csp).not.toContain("upgrade-insecure-requests");
  });

  // POST_V1_ROADMAP items 4 & 5 + MOBILE.md pre-wrapper checklist: the desktop
  // (Tauri) and Android (Capacitor) shells must be able to reach the app from
  // their native origin. Guard it so the requirement can't silently regress.
  it("allows the native wrapper origins in connect-src (desktop + Android shells)", () => {
    for (const isDev of [true, false]) {
      const cs = directive(buildCsp("abc123", isDev), "connect-src");
      expect(cs).toContain("'self'");
      for (const origin of NATIVE_APP_ORIGINS) {
        expect(cs, `connect-src should list ${origin} (dev=${isDev})`).toContain(origin);
      }
    }
  });

  it("does NOT grant page-origin fetch to bare https://localhost (loopback)", () => {
    const cs = directive(buildCsp("abc123", false), "connect-src");
    // https://tauri.localhost is fine; the bare https://localhost token is the
    // one we deliberately withhold (see csp.ts comment).
    expect(cs.split(/\s+/)).not.toContain("https://localhost");
  });
});
