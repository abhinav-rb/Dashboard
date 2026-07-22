// SERVER-ONLY. Shared Google Calendar sync used by both the manual "SYNC" button
// (lib/actions/integrations.ts) and the nightly cron (app/api/cron/rollover).
// Pulls the upcoming week of events into schedule_items, non-destructive to the
// user's manual items. One Calendar API call covers the whole window.
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { encryptSecret, decryptSecret } from "@/lib/crypto";
import { refreshAccessToken, fetchCalendarEvents } from "./google";
import { dayRangeIso, mapEventToScheduleItem, addDaysToKey } from "./google-oauth";

/** How many days ahead (incl. today) the calendar sync covers. */
export const SYNC_DAYS = 7;

function todayInTz(timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
}

/** Ensure a fresh access token, refreshing (and persisting) if it's expired. */
async function ensureAccessToken(admin: SupabaseClient, userId: string, src: { access_token_enc: string; refresh_token_enc: string | null; meta: unknown }): Promise<string> {
  let accessToken = decryptSecret(src.access_token_enc);
  const meta = (src.meta ?? {}) as { expires_at?: number; email?: string; scope?: string };
  if (!meta.expires_at || Date.now() >= meta.expires_at - 60_000) {
    if (!src.refresh_token_enc) throw new Error("Google session expired — reconnect Google Calendar.");
    const refreshed = await refreshAccessToken(decryptSecret(src.refresh_token_enc));
    accessToken = refreshed.access_token;
    await admin
      .from("connected_sources")
      .update({ access_token_enc: encryptSecret(accessToken), meta: { ...meta, expires_at: Date.now() + refreshed.expires_in * 1000 } })
      .eq("user_id", userId)
      .eq("provider", "google-calendar");
  }
  return accessToken;
}

/**
 * Sync the next `days` days of a user's primary Google Calendar into schedule_items
 * (source google-calendar). One fetch for the whole window; per-day it replaces only
 * prior google-calendar rows (manual items untouched). Returns the events written.
 */
export async function syncGoogleCalendarForUser(admin: SupabaseClient, userId: string, timezone: string, days: number = SYNC_DAYS): Promise<{ count: number }> {
  const { data: src } = await admin
    .from("connected_sources")
    .select("access_token_enc, refresh_token_enc, meta")
    .eq("user_id", userId)
    .eq("provider", "google-calendar")
    .maybeSingle();
  if (!src?.access_token_enc) throw new Error("Google Calendar not connected");

  const accessToken = await ensureAccessToken(admin, userId, src);

  const today = todayInTz(timezone);
  const timeMin = dayRangeIso(today, timezone).timeMin;
  const timeMax = dayRangeIso(addDaysToKey(today, days - 1), timezone).timeMax;
  const events = await fetchCalendarEvents(accessToken, timeMin, timeMax);

  let total = 0;
  for (let d = 0; d < days; d++) {
    const dateKey = addDaysToKey(today, d);
    const rows = events
      .map((e) => mapEventToScheduleItem(e, timezone, dateKey))
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .map((m) => ({ user_id: userId, date: dateKey, start_min: m.start_min, end_min: m.end_min, title: m.title, source: "google-calendar" }));

    const { error: delErr } = await admin
      .from("schedule_items")
      .delete()
      .eq("user_id", userId)
      .eq("date", dateKey)
      .eq("source", "google-calendar");
    if (delErr) throw new Error("Couldn't refresh Google Calendar events. Try again.");
    if (rows.length > 0) {
      const { error: insErr } = await admin.from("schedule_items").insert(rows);
      if (insErr) throw new Error("Couldn't import Google Calendar events. Try again.");
    }
    total += rows.length;
  }

  await admin
    .from("connected_sources")
    .update({ last_sync: new Date().toISOString(), status: "connected" })
    .eq("user_id", userId)
    .eq("provider", "google-calendar");
  return { count: total };
}

/** Don't re-sync a user more often than this (frequency-agnostic: safe whether the
 *  cron fires daily on Vercel Hobby or more often). */
const MIN_SYNC_INTERVAL_MS = 20 * 60 * 60 * 1000;

/**
 * Auto-sync (called from the daily rollover cron). Refreshes the upcoming week for
 * each connected user that hasn't synced in the last ~20h. Gating on last_sync age
 * (rather than a local-midnight hour) means it works with Vercel Hobby's once-daily
 * cron and can't over-sync on a more frequent schedule. Per-user failures are
 * isolated and flag that source.
 */
export async function autoSyncDueCalendars(admin: SupabaseClient): Promise<{ synced: number; events: number }> {
  const { data: sources } = await admin
    .from("connected_sources")
    .select("user_id, last_sync")
    .eq("provider", "google-calendar")
    .eq("status", "connected");

  const now = Date.now();
  let synced = 0;
  let events = 0;
  for (const s of sources ?? []) {
    if (s.last_sync && now - Date.parse(s.last_sync) < MIN_SYNC_INTERVAL_MS) continue; // synced recently
    const { data: profile } = await admin.from("profiles").select("timezone").eq("id", s.user_id).single();
    const tz = profile?.timezone || "UTC";
    try {
      const r = await syncGoogleCalendarForUser(admin, s.user_id, tz, SYNC_DAYS);
      synced++;
      events += r.count;
    } catch {
      await admin.from("connected_sources").update({ status: "error" }).eq("user_id", s.user_id).eq("provider", "google-calendar");
    }
  }
  return { synced, events };
}
