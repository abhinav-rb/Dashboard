// SERVER-ONLY. Google Health API (v4) connector — reads a day's fitness metrics
// and writes them into health_metrics. Data originates from the user's Fitbit /
// Pixel Watch surfaced through Google Health. Every fetch goes through
// assertPublicUrl() + redirect:"error" (SECURITY.md §7). Tokens live only here.
//
// NOTE (mapping): steps and sleep are derived from confirmed response shapes
// (steps.count; sleep session interval duration). Calories uses a best-effort
// energy-field extraction pending confirmation against a live response — it
// degrades to "skip" if the field isn't found, so it can never write bad data.
// Google Health has NO nutrition data, so protein/carbs/fat/fiber stay manual.
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { encryptSecret, decryptSecret } from "@/lib/crypto";
import { refreshAccessToken } from "./google";
import { addDaysToKey } from "./google-oauth";
import { assertPublicUrl } from "@/lib/security/ssrf";

const DATAPOINTS_BASE = "https://health.googleapis.com/v4/users/me/dataTypes";

function todayInTz(timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
}

/** Ensure a fresh access token, refreshing + persisting if expired. */
async function ensureAccessToken(admin: SupabaseClient, userId: string, src: { access_token_enc: string; refresh_token_enc: string | null; meta: unknown }): Promise<string> {
  let accessToken = decryptSecret(src.access_token_enc);
  const meta = (src.meta ?? {}) as { expires_at?: number };
  if (!meta.expires_at || Date.now() >= meta.expires_at - 60_000) {
    if (!src.refresh_token_enc) throw new Error("Google session expired — reconnect Google Health.");
    const refreshed = await refreshAccessToken(decryptSecret(src.refresh_token_enc));
    accessToken = refreshed.access_token;
    await admin
      .from("connected_sources")
      .update({ access_token_enc: encryptSecret(accessToken), meta: { ...meta, expires_at: Date.now() + refreshed.expires_in * 1000 } })
      .eq("user_id", userId)
      .eq("provider", "google-health");
  }
  return accessToken;
}

type DataPoint = Record<string, unknown>;

/** The per-type payload object inside a dataPoint (key is the type name, various cases). */
function payload(dp: DataPoint, dataType: string): Record<string, unknown> | null {
  const camel = dataType.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
  const snake = dataType.replace(/-/g, "_");
  const v = dp[dataType] ?? dp[camel] ?? dp[snake];
  return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
}

/** GET a day's dataPoints for one data type. Endpoint uses kebab-case, filter snake_case. */
async function fetchDataPoints(accessToken: string, dataType: string, civilMin: string, civilMax: string): Promise<DataPoint[]> {
  const snake = dataType.replace(/-/g, "_");
  const filter = `${snake}.interval.civil_start_time >= "${civilMin}" AND ${snake}.interval.civil_start_time < "${civilMax}"`;
  const url = new URL(`${DATAPOINTS_BASE}/${dataType}/dataPoints`);
  url.searchParams.set("filter", filter);
  await assertPublicUrl(url.toString());
  const res = await fetch(url, {
    headers: { authorization: `Bearer ${accessToken}`, accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Google Health returned ${res.status} for ${dataType}`);
  const data = (await res.json()) as { dataPoints?: DataPoint[] };
  return Array.isArray(data.dataPoints) ? data.dataPoints : [];
}

/** Sum step counts for the day (confirmed shape: steps.count). */
async function readSteps(token: string, min: string, max: string): Promise<number | null> {
  const pts = await fetchDataPoints(token, "steps", min, max);
  const total = pts.reduce((s, dp) => s + (Number((payload(dp, "steps") as { count?: unknown } | null)?.count) || 0), 0);
  return total > 0 ? Math.round(total) : null;
}

/** The calendar day (YYYY-MM-DD) an ISO instant falls on, in `timeZone`. */
function zonedDateKey(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date(iso));
}

/**
 * Sleep hours for `day`, attributed to the WAKE day (the day the session ends) —
 * the way Fitbit/Pixel report a night's sleep. We widen the query to the prior
 * evening (bedtimes before local midnight) and keep only sessions that END on `day`,
 * so a 23:30→07:00 night lands on the wake day, not the bedtime day.
 */
async function readSleepHours(token: string, day: string, timeZone: string): Promise<number | null> {
  const civilMin = `${addDaysToKey(day, -1)}T00:00:00`;
  const civilMax = `${addDaysToKey(day, 1)}T00:00:00`;
  const pts = await fetchDataPoints(token, "sleep", civilMin, civilMax);
  let mins = 0;
  for (const dp of pts) {
    const iv = (payload(dp, "sleep") as { interval?: { startTime?: string; endTime?: string } } | null)?.interval;
    if (iv?.startTime && iv?.endTime && zonedDateKey(iv.endTime, timeZone) === day) {
      mins += (Date.parse(iv.endTime) - Date.parse(iv.startTime)) / 60_000;
    }
  }
  return mins > 0 ? Math.round((mins / 60) * 10) / 10 : null;
}

// Nutrition (food intake) — calories consumed + macros. Sourced from Google Health
// nutrition, which is where a linked MyFitnessPal / food log lands. Our `calories`
// field is intake (target ~2000), so it comes from here, not active-energy-burned.
//
// The nutrition dataType id, filter field, and payload field names are BEST-EFFORT
// (Google's per-type reference wasn't fully confirmable). Extraction is defensive
// and the whole reader skips on any error, so macros simply stay manual if the shape
// differs — confirm against one live response after linking MyFitnessPal.
const NUTRIENT_KEYS: [string, string[]][] = [
  ["calories", ["calories", "energy", "caloriesConsumed", "kilocalories", "kcal"]],
  ["protein", ["protein"]],
  ["carbs", ["carbohydrates", "carbs", "carbohydrate", "totalCarbohydrate"]],
  ["fat", ["fat", "totalFat", "totalLipid"]],
  ["fiber", ["fiber", "dietaryFiber"]],
];

/** Pull a numeric nutrient from a payload, handling `n` and `{value:n}` shapes. */
function nutrientValue(p: Record<string, unknown>, keys: string[]): number | null {
  for (const k of keys) {
    const raw = p[k];
    const v = typeof raw === "object" && raw ? Number((raw as { value?: unknown }).value) : Number(raw);
    if (!Number.isNaN(v)) return v;
  }
  return null;
}

async function readNutrition(token: string, min: string, max: string): Promise<Record<string, number>> {
  const pts = await fetchDataPoints(token, "nutrition", min, max);
  const totals: Record<string, number> = {};
  for (const dp of pts) {
    const p = payload(dp, "nutrition");
    if (!p) continue;
    for (const [field, keys] of NUTRIENT_KEYS) {
      const v = nutrientValue(p, keys);
      if (v !== null) totals[field] = (totals[field] ?? 0) + v;
    }
  }
  const out: Record<string, number> = {};
  for (const [field] of NUTRIENT_KEYS) if (totals[field] !== undefined && totals[field]! > 0) out[field] = Math.round(totals[field]!);
  return out;
}

/**
 * Sync one day of Google Health data into health_metrics (source google-health).
 * Manual precedence: if the day's row was manually entered, only fills fields the
 * user left blank; otherwise writes the synced metrics. Returns which fields landed.
 */
export async function syncGoogleHealthForUser(admin: SupabaseClient, userId: string, timezone: string, dateKey?: string): Promise<{ fields: string[] }> {
  const { data: src } = await admin
    .from("connected_sources")
    .select("access_token_enc, refresh_token_enc, meta")
    .eq("user_id", userId)
    .eq("provider", "google-health")
    .maybeSingle();
  if (!src?.access_token_enc) throw new Error("Google Health not connected");

  const token = await ensureAccessToken(admin, userId, src);
  const day = dateKey ?? todayInTz(timezone);
  const civilMin = `${day}T00:00:00`;
  const civilMax = `${addDaysToKey(day, 1)}T00:00:00`;

  // Each reader is independent and may contribute one or more health_metrics
  // fields — a failure for one (e.g. a data type the account doesn't have) is
  // isolated so the others still sync. steps/sleep from fitness; calories + macros
  // from nutrition (a linked MyFitnessPal food log surfaces here).
  const metrics: Record<string, number> = {};
  const readers: (() => Promise<Record<string, number>>)[] = [
    async (): Promise<Record<string, number>> => {
      const v = await readSteps(token, civilMin, civilMax);
      return v !== null ? { steps: v } : {};
    },
    async (): Promise<Record<string, number>> => {
      const v = await readSleepHours(token, day, timezone);
      return v !== null ? { sleep: v } : {};
    },
    () => readNutrition(token, civilMin, civilMax),
  ];
  let succeeded = 0; // readers that completed (incl. "no data"), vs. threw
  for (const read of readers) {
    try {
      Object.assign(metrics, await read());
      succeeded++;
    } catch {
      /* this data type errored (missing for the account, or transient) */
    }
  }
  // If EVERY reader failed (e.g. revoked token, outage), surface it instead of
  // silently stamping "connected / last synced now" with no data written.
  if (succeeded === 0) throw new Error("Couldn't reach Google Health — reconnect if this keeps happening.");

  const fields = Object.keys(metrics);
  if (fields.length > 0) {
    const { data: existing } = await admin
      .from("health_metrics")
      .select("calories, protein, steps, sleep, carbs, fat, fiber, source")
      .eq("user_id", userId)
      .eq("date", day)
      .maybeSingle();

    if (existing && existing.source === "manual") {
      // Manual wins: only fill fields the user left blank.
      const patch: Record<string, number> = {};
      for (const f of fields) if ((existing as Record<string, unknown>)[f] == null) patch[f] = metrics[f]!;
      if (Object.keys(patch).length > 0) {
        await admin.from("health_metrics").update({ ...patch, updated_at: new Date().toISOString() }).eq("user_id", userId).eq("date", day);
      }
    } else {
      await admin.from("health_metrics").upsert({ user_id: userId, date: day, ...metrics, source: "google-health", updated_at: new Date().toISOString() }, { onConflict: "user_id,date" });
    }
  }

  await admin
    .from("connected_sources")
    .update({ last_sync: new Date().toISOString(), status: "connected" })
    .eq("user_id", userId)
    .eq("provider", "google-health");

  return { fields };
}
