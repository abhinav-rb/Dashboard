// OAuth `state` that is cryptographically bound to the session user, so the
// callback can reject a state that wasn't issued to the user completing the flow
// (defeats account-linking CSRF even if the double-submit cookie is injected via
// a cookie-tossing primitive). No `server-only` marker so it stays unit-testable;
// it reads APP_ENCRYPTION_KEY (server-only env) and node:crypto, and is only ever
// imported from server routes.
import { createHmac, createHash, randomBytes, timingSafeEqual } from "node:crypto";

function stateKey(): Buffer {
  const k = process.env.APP_ENCRYPTION_KEY;
  if (!k) throw new Error("APP_ENCRYPTION_KEY not set");
  return createHash("sha256").update(`oauth-state:${k}`).digest();
}

/** `nonce.hmac` where hmac = HMAC(key, `${userId}:${nonce}`). Bound to userId. */
export function signOAuthState(userId: string): string {
  const nonce = randomBytes(16).toString("base64url");
  const mac = createHmac("sha256", stateKey()).update(`${userId}:${nonce}`).digest("base64url");
  return `${nonce}.${mac}`;
}

/** True iff `state` is a well-formed token that was issued for `userId`. */
export function verifyOAuthState(state: string | null | undefined, userId: string): boolean {
  if (!state) return false;
  const dot = state.indexOf(".");
  if (dot <= 0) return false;
  const nonce = state.slice(0, dot);
  const mac = state.slice(dot + 1);
  if (!nonce || !mac) return false;
  const expected = createHmac("sha256", stateKey()).update(`${userId}:${nonce}`).digest("base64url");
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
