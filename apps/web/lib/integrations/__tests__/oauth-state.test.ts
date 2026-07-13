import { describe, it, expect, beforeAll } from "vitest";
import { signOAuthState, verifyOAuthState } from "../oauth-state";

beforeAll(() => {
  process.env.APP_ENCRYPTION_KEY = "test-key-for-oauth-state-only";
});

describe("OAuth state binding (HMAC to user id)", () => {
  it("verifies a state against the user it was issued for", () => {
    const state = signOAuthState("user-A");
    expect(verifyOAuthState(state, "user-A")).toBe(true);
  });

  it("rejects a state issued for a DIFFERENT user (account-linking CSRF defense)", () => {
    const attackerState = signOAuthState("attacker");
    // Even though the attacker could plant this state as a cookie, it won't verify
    // against the victim's session id in the callback.
    expect(verifyOAuthState(attackerState, "victim")).toBe(false);
  });

  it("rejects tampered / malformed / empty states", () => {
    const state = signOAuthState("user-A");
    expect(verifyOAuthState(state.replace(/.$/, "x"), "user-A")).toBe(false); // flipped mac char
    expect(verifyOAuthState("nonce-only", "user-A")).toBe(false);
    expect(verifyOAuthState("", "user-A")).toBe(false);
    expect(verifyOAuthState(null, "user-A")).toBe(false);
    expect(verifyOAuthState(".abc", "user-A")).toBe(false);
  });

  it("uses a fresh nonce each call (states are not reused verbatim)", () => {
    expect(signOAuthState("user-A")).not.toBe(signOAuthState("user-A"));
  });
});
