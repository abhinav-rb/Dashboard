/**
 * Rate limiting for all endpoints (SECURITY.md §3).
 *
 * Policy (enforced in middleware.ts, which runs before every route):
 *   - AUTH routes (/login, /signup, /auth/*, /api/auth/*): max 5 attempts / 15 min / IP.
 *   - General API + Server Actions (POST): 60 requests / min / IP.
 *   - Page GETs: 300 requests / min / IP (bot/scrape guard).
 *
 * Implementation notes:
 *   - Fixed-window counter in an in-memory Map. On Vercel Edge, memory is
 *     per-isolate, so this is BEST-EFFORT in serverless — good for dev and as
 *     defense-in-depth, NOT sufficient alone at scale. Before public launch,
 *     swap the store for a durable one (Upstash Redis / Vercel KV) — the
 *     RateLimitStore interface below is the seam. (Tracked in SECURITY.md §12.)
 *   - The map is capped (MAX_KEYS) and pruned to prevent memory-exhaustion DoS
 *     via key flooding (spoofed IPs).
 *   - Never trust raw `x-forwarded-for` blindly: we take the FIRST hop only on
 *     platforms that overwrite it (Vercel does); locally it falls back to a
 *     stable "local" key.
 */

export interface RateLimitRule {
  /** Max requests allowed within the window. */
  limit: number;
  /** Window length in milliseconds. */
  windowMs: number;
}

export const RULES = {
  /** User requirement: max 5 attempts on all authentication routes. */
  auth: { limit: 5, windowMs: 15 * 60_000 } satisfies RateLimitRule,
  /** Mutating/API traffic. */
  api: { limit: 60, windowMs: 60_000 } satisfies RateLimitRule,
  /** Plain page loads. */
  pages: { limit: 300, windowMs: 60_000 } satisfies RateLimitRule,
  /** BYOK assistant proxy — per user, not per IP (see limitByKey). */
  ai: { limit: 20, windowMs: 60_000 } satisfies RateLimitRule,
} as const;

interface WindowEntry {
  count: number;
  resetAt: number;
}

export interface RateLimitResult {
  limited: boolean;
  remaining: number;
  /** Epoch ms when the current window resets. */
  resetAt: number;
}

/** Seam for swapping in a durable store (Upstash/KV) before launch. */
export interface RateLimitStore {
  hit(key: string, rule: RateLimitRule, now: number): RateLimitResult;
}

const MAX_KEYS = 10_000;

class MemoryStore implements RateLimitStore {
  private windows = new Map<string, WindowEntry>();

  hit(key: string, rule: RateLimitRule, now: number): RateLimitResult {
    const existing = this.windows.get(key);

    if (!existing || existing.resetAt <= now) {
      // New window. Prune expired entries when the map grows too large so an
      // attacker rotating keys can't exhaust memory.
      if (this.windows.size >= MAX_KEYS) {
        for (const [k, v] of this.windows) {
          if (v.resetAt <= now) this.windows.delete(k);
        }
        // Still full of *live* windows? Drop oldest-resetting entries (fail-open
        // for the evicted keys is acceptable; the alternative is an OOM crash).
        if (this.windows.size >= MAX_KEYS) {
          const oldest = [...this.windows.entries()]
            .sort((a, b) => a[1].resetAt - b[1].resetAt)
            .slice(0, Math.floor(MAX_KEYS / 10));
          for (const [k] of oldest) this.windows.delete(k);
        }
      }
      const entry: WindowEntry = { count: 1, resetAt: now + rule.windowMs };
      this.windows.set(key, entry);
      return { limited: false, remaining: rule.limit - 1, resetAt: entry.resetAt };
    }

    existing.count += 1;
    const limited = existing.count > rule.limit;
    return {
      limited,
      remaining: Math.max(0, rule.limit - existing.count),
      resetAt: existing.resetAt,
    };
  }
}

const store: RateLimitStore = new MemoryStore();

/**
 * Durable store backed by Upstash Redis (REST). A single pipelined round trip does
 * a fixed-window counter: INCR the key, set the TTL only on the first hit (EXPIRE
 * NX), and read the remaining TTL for an accurate reset time. Activates only when
 * UPSTASH_REDIS_REST_URL + _TOKEN are set; otherwise we use the in-memory store.
 */
class UpstashStore {
  constructor(
    private readonly url: string,
    private readonly token: string,
  ) {}

  async hit(key: string, rule: RateLimitRule, now: number): Promise<RateLimitResult> {
    const ttl = Math.max(1, Math.round(rule.windowMs / 1000));
    const res = await fetch(`${this.url}/pipeline`, {
      method: "POST",
      headers: { authorization: `Bearer ${this.token}`, "content-type": "application/json" },
      body: JSON.stringify([
        ["INCR", key],
        ["EXPIRE", key, ttl, "NX"],
        ["PTTL", key],
      ]),
      signal: AbortSignal.timeout(2_000),
    });
    if (!res.ok) throw new Error(`upstash ${res.status}`);
    const data = (await res.json()) as { result?: unknown }[];
    const count = Number(data[0]?.result ?? 0);
    const pttl = Number(data[2]?.result ?? rule.windowMs);
    return {
      limited: count > rule.limit,
      remaining: Math.max(0, rule.limit - count),
      resetAt: now + (pttl > 0 ? pttl : rule.windowMs),
    };
  }
}

let durable: UpstashStore | null | undefined;
function getDurable(): UpstashStore | null {
  if (durable !== undefined) return durable;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  durable = url && token ? new UpstashStore(url, token) : null;
  if (!durable && process.env.NODE_ENV === "production") {
    // In-memory limiting is per-serverless-isolate → the 5/15min auth guarantee
    // is not met at scale. Provision Upstash (SECURITY.md §11) before real traffic.
    console.warn("[rate-limit] UPSTASH_REDIS_REST_URL/_TOKEN unset — using best-effort in-memory limiter in production.");
  }
  return durable;
}

/** Hit the durable store if configured, else the in-memory one. On an Upstash
 *  error we fall back to in-memory (degrade to per-isolate limiting, not no limit)
 *  so a KV outage can't take the app down. */
async function hitDurable(key: string, rule: RateLimitRule, now: number): Promise<RateLimitResult> {
  const d = getDurable();
  if (!d) return store.hit(key, rule, now);
  try {
    return await d.hit(key, rule, now);
  } catch {
    return store.hit(key, rule, now);
  }
}

/**
 * Extract a stable client key (SECURITY.md §9b — XFF spoofing).
 *
 * `x-real-ip` is set by the platform edge (Vercel) from the actual TCP peer and
 * cannot be spoofed by the client → prefer it. If only `x-forwarded-for` exists,
 * take the **rightmost** hop (the one appended by the trusted proxy nearest us);
 * the **leftmost** hop is client-supplied and forgeable — using it would let an
 * attacker rotate the header to get a fresh bucket per request and bypass the
 * 5-attempt limit. Locally neither header exists → a single "local" bucket.
 */
export function clientKey(headers: Headers): string {
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real;
  const xff = headers.get("x-forwarded-for");
  if (xff) {
    const hops = xff
      .split(",")
      .map((h) => h.trim())
      .filter(Boolean);
    const last = hops[hops.length - 1];
    if (last) return last;
  }
  return "local";
}

/** Which rule class a path belongs to. Auth paths MUST stay in this list —
 *  any new authentication route added later must match one of these prefixes
 *  (or be added here) to inherit the 5-attempt limit. */
export function ruleForPath(pathname: string, method: string): keyof typeof RULES {
  const p = pathname.toLowerCase();
  // Only *submissions* (non-GET) to an auth route count as an "attempt" for the
  // strict 5/15min limit — otherwise merely viewing /login (incl. redirects into
  // it) would lock a user out. Fixes the SECURITY.md §9b "GET /login" item.
  const isAuthPath =
    p === "/login" ||
    p === "/signup" ||
    p.startsWith("/api/auth/") ||
    p.startsWith("/login/") ||
    p.startsWith("/signup/");
  if (isAuthPath && method !== "GET") return "auth";
  if (p.startsWith("/api/") || method !== "GET") return "api";
  return "pages";
}

/**
 * Rate-limit against an arbitrary caller-supplied key (e.g. a user id) rather
 * than the request IP. Used by the assistant proxy so limits follow the account,
 * not the network. Shares the same in-memory store (swap for KV before scale).
 */
export async function limitByKey(key: string, rule: RateLimitRule, now: number = Date.now()): Promise<RateLimitResult> {
  return hitDurable(key, rule, now);
}

export async function checkRateLimit(
  pathname: string,
  method: string,
  headers: Headers,
  now: number = Date.now(),
): Promise<RateLimitResult & { rule: keyof typeof RULES }> {
  const ruleName = ruleForPath(pathname, method);
  const rule = RULES[ruleName];
  // Key by rule class + client so auth attempts and page loads don't share a bucket.
  const key = `${ruleName}:${clientKey(headers)}`;
  return { ...(await hitDurable(key, rule, now)), rule: ruleName };
}
