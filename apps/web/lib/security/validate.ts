/**
 * Input validation & sanitization (SECURITY.md §4).
 *
 * EVERY user-supplied value that reaches a Server Action, Route Handler, or
 * Edge Function MUST pass through a schema in this file (or one composed from
 * these). Rules:
 *   - Whitelist-shape validation (zod), never blacklist.
 *   - Hard length caps on every string (reject, don't truncate silently).
 *   - Oversized/malformed request bodies are rejected before parsing work.
 *   - Text is sanitized of control characters; we do NOT strip HTML here —
 *     output encoding is React's job (never use dangerouslySetInnerHTML with
 *     user content; see SECURITY.md §4).
 */

import { z } from "zod";

// ---------- limits (single source of truth) ----------
export const LIMITS = {
  /** Max JSON body size for any API/action payload. */
  MAX_BODY_BYTES: 64 * 1024, // 64 KiB — journal text (20k chars) fits comfortably
  NAME: 200, // habit/task/schedule/goal names & titles
  TAG: 40,
  JOURNAL_TITLE: 200,
  JOURNAL_TEXT: 20_000,
  GOAL_DESCRIPTION: 2_000,
  MODEL_NAME: 100,
  URL: 2_048,
  TIMEZONE: 64,
} as const;

// ---------- sanitization ----------

/**
 * Strip C0/C1 control characters (except \n and \t), normalize Unicode to NFC,
 * and trim. Applied to every free-text field via `text()` below.
 */
export function sanitizeText(input: string): string {
  return input
    .normalize("NFC")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
    .trim();
}

/** Sanitized, length-capped, non-empty text field. */
const text = (max: number) =>
  z
    .string()
    .max(max * 2) // pre-cap before transform so pathological input is rejected early
    .transform(sanitizeText)
    .pipe(z.string().min(1).max(max));

/** Same but empty allowed (optional descriptions etc.). */
const textAllowEmpty = (max: number) =>
  z
    .string()
    .max(max * 2)
    .transform(sanitizeText)
    .pipe(z.string().max(max));

// ---------- shared field schemas ----------

/** Calendar date key, YYYY-MM-DD, and must be a real calendar date. */
export const dateKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "expected YYYY-MM-DD")
  .refine((s) => {
    const [y, m, d] = s.split("-").map(Number);
    if (!y || !m || !d) return false;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }, "not a real calendar date");

/** Minutes-from-midnight (schedule items). */
export const minutesFromMidnight = z.number().int().min(0).max(1440);

export const uuid = z.string().uuid();

export const mood = z.enum(["FOCUSED", "CALM", "TIRED", "PROUD", "CURIOUS"]);

export const ianaTimezone = z
  .string()
  .max(LIMITS.TIMEZONE)
  .refine((tz) => {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, "invalid IANA timezone");

// ---------- domain schemas (used by the P3+ Action Layer / API routes) ----------

export const habitInput = z.object({
  name: text(LIMITS.NAME),
  position: z.number().int().min(0).max(4).optional(),
});

export const taskInput = z.object({
  date: dateKey,
  name: text(LIMITS.NAME),
  tag: textAllowEmpty(LIMITS.TAG).optional(),
  goalId: uuid.optional(),
});

export const scheduleItemInput = z
  .object({
    date: dateKey,
    startMin: minutesFromMidnight,
    endMin: minutesFromMidnight,
    title: text(LIMITS.NAME),
    tag: textAllowEmpty(LIMITS.TAG).optional(),
    goalId: uuid.optional(),
  })
  .refine((v) => v.endMin > v.startMin, { message: "end must be after start" });

export const journalEntryInput = z.object({
  date: dateKey,
  title: textAllowEmpty(LIMITS.JOURNAL_TITLE).optional(),
  mood: mood.optional(),
  text: text(LIMITS.JOURNAL_TEXT),
});

export const goalInput = z.object({
  title: text(LIMITS.NAME),
  description: textAllowEmpty(LIMITS.GOAL_DESCRIPTION).optional(),
});

export const healthMetricsInput = z.object({
  date: dateKey,
  calories: z.number().min(0).max(20_000).optional(),
  protein: z.number().min(0).max(2_000).optional(),
  steps: z.number().int().min(0).max(200_000).optional(),
  sleep: z.number().min(0).max(100).optional(),
  carbs: z.number().min(0).max(5_000).optional(),
  fat: z.number().min(0).max(2_000).optional(),
  fiber: z.number().min(0).max(500).optional(),
});

// ---------- BYOK AI credential schema (incl. SSRF guard) ----------

export const aiProvider = z.enum(["anthropic", "openai", "gemini", "openai-compatible"]);

/**
 * SSRF guard for user-supplied AI base URLs (BUILD_PLAN §7.4): https-only, no
 * credentials in the URL, and never a private/loopback/link-local/metadata host.
 * NOTE: hostname checks alone can be bypassed via DNS rebinding — the server-side
 * proxy must ALSO pin/verify the resolved IP at fetch time (SECURITY.md §7).
 */
export function assertSafeBaseUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("invalid URL");
  }
  if (url.protocol !== "https:") throw new Error("base URL must be https");
  if (url.username || url.password) throw new Error("credentials in URL are not allowed");
  // Normalize: lowercase, strip a trailing FQDN-root dot, unwrap IPv6 brackets.
  let host = url.hostname.toLowerCase().replace(/\.$/, "");
  const bracketed = host.startsWith("[") && host.endsWith("]");
  if (bracketed) host = host.slice(1, -1);
  const isV6 = bracketed || host.includes(":");

  // A standard dotted-quad IPv4 (each octet 1-3 digits).
  const dottedQuad = /^\d{1,3}(\.\d{1,3}){3}$/.test(host);

  // Block numeric-IP *encodings* that smuggle loopback past a naive check:
  // decimal (2130706433), octal (0177.0.0.1), hex (0x7f000001 / 0x7f.0.0.1).
  if (!isV6 && !dottedQuad && (/^[0-9.]+$/.test(host) || /0x[0-9a-f]/i.test(host))) {
    throw new Error("numeric host encoding is not allowed");
  }

  // Embedded IPv4 (dotted-quad, or the tail of an IPv4-mapped IPv6 like ::ffff:127.0.0.1).
  const v4 = dottedQuad ? host : host.match(/(?:^|:)((?:\d{1,3}\.){3}\d{1,3})$/)?.[1];
  const privateV4 = (ip: string) =>
    /^0\./.test(ip) ||
    /^127\./.test(ip) ||
    /^10\./.test(ip) ||
    /^192\.168\./.test(ip) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ||
    /^169\.254\./.test(ip) ||
    ip === "0.0.0.0" ||
    ip === "255.255.255.255";

  // IPv6 checks only apply to actual IPv6 literals (fixes the fd*/fe80* false
  // positives that blocked legitimate domains starting "fd"/"fe").
  const v6Private =
    isV6 &&
    (host === "::1" ||
      host === "::" ||
      host === "0:0:0:0:0:0:0:1" ||
      host.startsWith("::ffff:") || // IPv4-mapped
      /^f[cd]/.test(host) || // unique-local fc00::/7
      /^fe[89ab]/.test(host)); // link-local fe80::/10

  const forbidden =
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    v6Private ||
    (!!v4 && privateV4(v4));

  if (forbidden) throw new Error("base URL host is not allowed");
  return url;
}

export const aiCredentialInput = z
  .object({
    provider: aiProvider,
    model: text(LIMITS.MODEL_NAME),
    baseUrl: z.string().max(LIMITS.URL).optional(),
    apiKey: z.string().min(8).max(512),
  })
  .superRefine((v, ctx) => {
    if (v.provider === "openai-compatible") {
      if (!v.baseUrl) {
        ctx.addIssue({ code: "custom", message: "baseUrl required for openai-compatible" });
        return;
      }
      try {
        assertSafeBaseUrl(v.baseUrl);
      } catch (e) {
        ctx.addIssue({ code: "custom", message: (e as Error).message });
      }
    } else if (v.baseUrl) {
      ctx.addIssue({ code: "custom", message: "baseUrl only allowed for openai-compatible" });
    }
  });

// ---------- body parsing with size + shape rejection ----------

const MAX_JSON_DEPTH = 16;

/** Depth of a parsed JSON value (arrays/objects), iteratively (no stack blow-up). */
function jsonDepth(value: unknown): number {
  let max = 0;
  const stack: { v: unknown; d: number }[] = [{ v: value, d: 1 }];
  while (stack.length) {
    const { v, d } = stack.pop()!;
    if (d > max) max = d;
    if (d > MAX_JSON_DEPTH) return d; // early out
    if (Array.isArray(v)) {
      for (const child of v) stack.push({ v: child, d: d + 1 });
    } else if (v && typeof v === "object") {
      for (const child of Object.values(v as Record<string, unknown>)) {
        stack.push({ v: child, d: d + 1 });
      }
    }
  }
  return max;
}

export class PayloadError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

/**
 * Read and validate a JSON request body. Rejects:
 *   - bodies larger than `maxBytes` (413) — checked via content-length AND actual bytes,
 *   - non-JSON / malformed JSON (400),
 *   - schema violations (422), with zod's error list.
 */
export async function readJsonBody<T>(
  request: Request,
  schema: z.ZodType<T>,
  maxBytes: number = LIMITS.MAX_BODY_BYTES,
): Promise<T> {
  const declared = request.headers.get("content-length");
  if (declared && Number(declared) > maxBytes) {
    throw new PayloadError("payload too large", 413);
  }

  const buf = await request.arrayBuffer();
  if (buf.byteLength > maxBytes) throw new PayloadError("payload too large", 413);

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(buf));
  } catch {
    throw new PayloadError("malformed JSON body", 400);
  }

  // Reject deeply-nested JSON before zod walks it (cheap DoS guard, SECURITY.md §9b).
  if (jsonDepth(parsed) > MAX_JSON_DEPTH) {
    throw new PayloadError("payload nested too deeply", 422);
  }

  const result = schema.safeParse(parsed);
  if (!result.success) {
    const detail = result.error.issues
      .slice(0, 5)
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new PayloadError(`invalid payload — ${detail}`, 422);
  }
  return result.data;
}
