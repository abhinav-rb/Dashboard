import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { settleDueDays } from "@/lib/rollover/settle";
import { autoSyncDueCalendars } from "@/lib/integrations/gcal-sync";

// Uses node:crypto (token decrypt) + node:dns (SSRF re-check) in the calendar sync.
export const runtime = "nodejs";

/**
 * Daily rollover endpoint (P4). Runs once a day (vercel.json `0 8 * * *` — chosen
 * for Vercel Hobby, which caps crons at once/day). settleDueDays is idempotent
 * catch-up: it freezes each user's completed days (up to their local "yesterday")
 * regardless of when it runs, so a once-daily run settles every finished day.
 * Then auto-syncs the upcoming week of Google Calendar for connected users that
 * haven't synced in ~20h.
 * Auth: requires `Authorization: Bearer ${CRON_SECRET}` — Vercel Cron sets this
 * automatically when CRON_SECRET is configured. Runs server-side only; the
 * middleware exempts /api from the login redirect so this reaches here.
 */
async function handle(request: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization");
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const admin = createAdminClient();
    const result = await settleDueDays(admin);
    // Non-fatal: a calendar-sync failure must not fail the scoring rollover.
    let calendarSync = { synced: 0, events: 0 };
    try {
      calendarSync = await autoSyncDueCalendars(admin);
    } catch {
      /* isolated per-user errors are already swallowed inside autoSyncDueCalendars */
    }
    return NextResponse.json({ ok: true, ...result, calendarSync });
  } catch (e) {
    // Log the real error server-side; don't echo internal/DB detail to the caller.
    console.error("[cron/rollover] failed:", e);
    return NextResponse.json({ error: "rollover_failed" }, { status: 500 });
  }
}

// Vercel Cron invokes via GET; allow POST for manual/testing too.
export const GET = handle;
export const POST = handle;
