// Pure Google OAuth / Calendar helpers — no server-only marker and no network,
// so they're unit-testable. The network side (token exchange, event fetch) lives
// in google.ts. Consent-URL building, id_token email decode, timezone-correct day
// bounds, and event→schedule-item mapping all live here.

export const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
export const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";

/** Least-privilege: identity (to show which account) + read-only calendar. */
export const GOOGLE_SCOPES = ["openid", "email", "https://www.googleapis.com/auth/calendar.readonly"];

/** Google Health API read-only scopes (steps/calories, sleep). Restricted scopes:
 *  fine for the owner as a test user; a public launch needs Google verification. */
export const GOOGLE_HEALTH_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly",
  "https://www.googleapis.com/auth/googlehealth.sleep.readonly",
  // Nutrition: calories consumed + macros. A MyFitnessPal food log linked inside
  // Google Health surfaces here, giving us protein/carbs/fat/fiber.
  "https://www.googleapis.com/auth/googlehealth.nutrition.readonly",
];

export interface GCalEvent {
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  summary?: string;
}

export interface MappedEvent {
  start_min: number;
  end_min: number;
  title: string;
}

/** Build the Google consent URL. `access_type=offline` + `prompt=consent` so we
 *  always receive a refresh token (needed to sync later without re-consent). */
export function buildConsentUrl(p: { clientId: string; redirectUri: string; state: string; scopes?: string[] }): string {
  const q = new URLSearchParams({
    client_id: p.clientId,
    redirect_uri: p.redirectUri,
    response_type: "code",
    scope: (p.scopes ?? GOOGLE_SCOPES).join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state: p.state,
  });
  return `${GOOGLE_AUTH_ENDPOINT}?${q.toString()}`;
}

/** Read the email from an id_token payload (no signature check — the token came
 *  straight from Google's token endpoint over TLS; this is display-only). */
export function decodeIdTokenEmail(idToken: string | undefined | null): string | null {
  if (!idToken) return null;
  const parts = idToken.split(".");
  if (parts.length < 2 || !parts[1]) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as { email?: unknown };
    return typeof payload.email === "string" ? payload.email : null;
  } catch {
    return null;
  }
}

/** Add `n` calendar days to a YYYY-MM-DD key (n may be negative). */
export const addDaysToKey = (dateKey: string, n: number): string => {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d!));
  dt.setUTCDate(dt.getUTCDate() + n);
  return dt.toISOString().slice(0, 10);
};

/** (localWallClock − utc) in ms for a given instant, in the given IANA zone. */
function tzOffsetMs(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instant));
  const map: Record<string, number> = {};
  for (const p of parts) if (p.type !== "literal") map[p.type] = Number(p.value);
  const asUtc = Date.UTC(map.year!, map.month! - 1, map.day!, map.hour!, map.minute!, map.second!);
  return asUtc - instant;
}

/** The UTC instant of local midnight for `dateKey` in `timeZone`. */
export function zonedMidnightUtc(dateKey: string, timeZone: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  const guess = Date.UTC(y!, m! - 1, d!, 0, 0, 0);
  // One correction handles all non-DST-transition midnights (the common case).
  return guess - tzOffsetMs(guess, timeZone);
}

/** RFC3339 [start, end) bounds of `dateKey` in `timeZone` — for Calendar timeMin/Max. */
export function dayRangeIso(dateKey: string, timeZone: string): { timeMin: string; timeMax: string } {
  return {
    timeMin: new Date(zonedMidnightUtc(dateKey, timeZone)).toISOString(),
    timeMax: new Date(zonedMidnightUtc(addDaysToKey(dateKey, 1), timeZone)).toISOString(),
  };
}

/** Minutes-from-midnight of an ISO instant, as read in `timeZone` (0–1439). */
function wallMinutes(iso: string, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(iso));
  let h = 0;
  let m = 0;
  for (const p of parts) {
    if (p.type === "hour") h = Number(p.value);
    if (p.type === "minute") m = Number(p.value);
  }
  return h * 60 + m;
}

/** The calendar day (YYYY-MM-DD) an ISO instant falls on, in `timeZone`. */
function zonedDateKey(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date(iso));
}

/**
 * Map a Google event to a schedule item on day `dateKey`, in the user's timezone.
 * Google's events.list returns any event that *intersects* the day, so we anchor
 * the portion that falls on `dateKey`: a start on an earlier day clamps to 00:00,
 * an end on a later day (incl. an event ending at next-day midnight) clamps to
 * 24:00 — preserving wall-clock minutes for the in-day part. Returns null for
 * all-day events and events that don't actually touch `dateKey`.
 */
export function mapEventToScheduleItem(ev: GCalEvent, timeZone: string, dateKey: string): MappedEvent | null {
  const s = ev.start?.dateTime;
  const e = ev.end?.dateTime;
  if (!s || !e) return null; // all-day / malformed
  const startDay = zonedDateKey(s, timeZone);
  const endDay = zonedDateKey(e, timeZone);
  if (startDay > dateKey || endDay < dateKey) return null; // doesn't touch this day

  const start_min = startDay < dateKey ? 0 : wallMinutes(s, timeZone);
  let end_min = endDay > dateKey ? 1440 : wallMinutes(e, timeZone);
  // schedule_items requires end > start; guard zero/negative spans.
  if (end_min <= start_min) {
    if (start_min >= 1440) return null;
    end_min = Math.min(1440, start_min + 30);
  }
  return { start_min, end_min, title: (ev.summary ?? "Untitled event").slice(0, 200) };
}
