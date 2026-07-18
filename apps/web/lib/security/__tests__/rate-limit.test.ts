import { describe, it, expect } from "vitest";
import { checkRateLimit, ruleForPath, clientKey, RULES } from "../rate-limit";

const headers = (ip: string) => new Headers({ "x-forwarded-for": ip });

describe("ruleForPath — auth SUBMISSIONS get the strict rule", () => {
  it("classifies POST to auth routes as 'auth'", () => {
    for (const p of ["/login", "/signup", "/api/auth/signin", "/LOGIN"]) {
      expect(ruleForPath(p, "POST")).toBe("auth");
    }
  });
  it("does NOT strict-limit GET auth pages (viewing /login must not lock out)", () => {
    expect(ruleForPath("/login", "GET")).toBe("pages");
    expect(ruleForPath("/signup", "GET")).toBe("pages");
    expect(ruleForPath("/auth/callback", "GET")).toBe("pages");
  });
  it("classifies API and mutations as 'api', plain GET pages as 'pages'", () => {
    expect(ruleForPath("/api/tasks", "GET")).toBe("api");
    expect(ruleForPath("/dashboard", "POST")).toBe("api");
    expect(ruleForPath("/dashboard", "GET")).toBe("pages");
  });
});

describe("checkRateLimit — max 5 attempts on auth routes", () => {
  it("allows exactly 5 auth attempts then limits the 6th", async () => {
    const h = headers("203.0.113.10");
    const now = 1_000_000;
    for (let i = 1; i <= 5; i++) {
      const r = await checkRateLimit("/login", "POST", h, now + i);
      expect(r.limited).toBe(false);
    }
    const sixth = await checkRateLimit("/login", "POST", h, now + 6);
    expect(sixth.limited).toBe(true);
    expect(sixth.rule).toBe("auth");
  });

  it("resets after the 15-minute window", async () => {
    const h = headers("203.0.113.11");
    const now = 2_000_000;
    for (let i = 0; i < 6; i++) await checkRateLimit("/login", "POST", h, now);
    expect((await checkRateLimit("/login", "POST", h, now)).limited).toBe(true);
    const after = now + RULES.auth.windowMs + 1;
    expect((await checkRateLimit("/login", "POST", h, after)).limited).toBe(false);
  });

  it("buckets different IPs and different rule classes separately", async () => {
    const now = 3_000_000;
    for (let i = 0; i < 6; i++) await checkRateLimit("/login", "POST", headers("203.0.113.12"), now);
    // Different IP unaffected:
    expect((await checkRateLimit("/login", "POST", headers("203.0.113.13"), now)).limited).toBe(false);
    // Same IP but page traffic unaffected (separate bucket):
    expect((await checkRateLimit("/", "GET", headers("203.0.113.12"), now)).limited).toBe(false);
  });
});

describe("clientKey — header handling", () => {
  it("prefers x-real-ip (platform-set, unspoofable)", () => {
    expect(clientKey(new Headers({ "x-real-ip": "9.9.9.9", "x-forwarded-for": "1.2.3.4" }))).toBe("9.9.9.9");
  });
  it("uses the RIGHTMOST x-forwarded-for hop (leftmost is client-spoofable)", () => {
    expect(clientKey(new Headers({ "x-forwarded-for": " 1.2.3.4 , 5.6.7.8 " }))).toBe("5.6.7.8");
  });
  it("falls back to 'local' with no headers", () => {
    expect(clientKey(new Headers())).toBe("local");
  });
});
