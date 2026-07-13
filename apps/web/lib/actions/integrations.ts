"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { encryptSecret, decryptSecret } from "@/lib/crypto";
import { assertSafeBaseUrl } from "@/lib/security/validate";
import { syncCanvasTodo } from "@/lib/integrations/canvas";
import { refreshAccessToken, fetchCalendarEvents } from "@/lib/integrations/google";
import { dayRangeIso, mapEventToScheduleItem } from "@/lib/integrations/google-oauth";
import { todayKey } from "@/lib/data/home";

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("unauthenticated");
  return user.id;
}

export type IntegrationState = { error?: string; ok?: boolean };

const canvasInput = z.object({
  institutionUrl: z.string().max(2048),
  token: z.string().min(8).max(1024),
});

export async function connectCanvas(_prev: IntegrationState, formData: FormData): Promise<IntegrationState> {
  const parsed = canvasInput.safeParse({
    institutionUrl: String(formData.get("institutionUrl") ?? "").trim(),
    token: String(formData.get("token") ?? "").trim(),
  });
  if (!parsed.success) return { error: "Enter your Canvas URL and access token." };

  let origin: string;
  try {
    origin = assertSafeBaseUrl(parsed.data.institutionUrl).origin;
  } catch (e) {
    return { error: (e as Error).message };
  }

  const userId = await requireUser();
  const admin = createAdminClient();
  await admin.from("connected_sources").upsert(
    {
      user_id: userId,
      provider: "canvas",
      status: "connected",
      access_token_enc: encryptSecret(parsed.data.token),
      meta: { institutionUrl: origin },
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,provider" },
  );
  revalidatePath("/account");
  return { ok: true };
}

export async function disconnectSource(provider: string): Promise<void> {
  const p = z.enum(["canvas", "google-calendar", "google-health"]).parse(provider);
  const userId = await requireUser();
  const admin = createAdminClient();
  await admin.from("connected_sources").delete().eq("user_id", userId).eq("provider", p);
  revalidatePath("/account");
}

export async function syncCanvas(): Promise<{ count: number }> {
  const userId = await requireUser();
  const admin = createAdminClient();
  const { data: src } = await admin
    .from("connected_sources")
    .select("access_token_enc, meta")
    .eq("user_id", userId)
    .eq("provider", "canvas")
    .maybeSingle();
  if (!src?.access_token_enc) throw new Error("Canvas not connected");

  const origin = (src.meta as { institutionUrl?: string })?.institutionUrl;
  if (!origin) throw new Error("Canvas institution URL missing");

  const items = await syncCanvasTodo(origin, decryptSecret(src.access_token_enc));

  const { data: profile } = await admin.from("profiles").select("timezone").eq("id", userId).single();
  const today = todayKey(profile?.timezone ?? "UTC");

  for (const it of items) {
    const date = it.due ? it.due.slice(0, 10) : today;
    await admin.from("tasks").insert({ user_id: userId, date, name: it.name.slice(0, 200), tag: "CANVAS", source: "canvas" });
  }
  await admin
    .from("connected_sources")
    .update({ last_sync: new Date().toISOString(), status: "connected" })
    .eq("user_id", userId)
    .eq("provider", "canvas");

  revalidatePath("/");
  revalidatePath("/account");
  return { count: items.length };
}

/**
 * Pull today's Google Calendar events into schedule_items (source google-calendar).
 * Refreshes the access token if expired. Non-destructive: replaces only prior
 * google-calendar rows for today, never the user's manual schedule items.
 */
export async function syncGoogleCalendar(): Promise<{ count: number }> {
  const userId = await requireUser();
  const admin = createAdminClient();
  const { data: src } = await admin
    .from("connected_sources")
    .select("access_token_enc, refresh_token_enc, meta")
    .eq("user_id", userId)
    .eq("provider", "google-calendar")
    .maybeSingle();
  if (!src?.access_token_enc) throw new Error("Google Calendar not connected");

  const { data: profile } = await admin.from("profiles").select("timezone").eq("id", userId).single();
  const tz = profile?.timezone ?? "UTC";
  const today = todayKey(tz);

  let accessToken = decryptSecret(src.access_token_enc);
  const meta = (src.meta ?? {}) as { expires_at?: number; email?: string; scope?: string };

  // Refresh if the access token is expired (or about to expire within 60s).
  if (!meta.expires_at || Date.now() >= meta.expires_at - 60_000) {
    if (!src.refresh_token_enc) throw new Error("Google session expired — reconnect Google Calendar.");
    const refreshed = await refreshAccessToken(decryptSecret(src.refresh_token_enc));
    accessToken = refreshed.access_token;
    await admin
      .from("connected_sources")
      .update({
        access_token_enc: encryptSecret(accessToken),
        meta: { ...meta, expires_at: Date.now() + refreshed.expires_in * 1000 },
      })
      .eq("user_id", userId)
      .eq("provider", "google-calendar");
  }

  const { timeMin, timeMax } = dayRangeIso(today, tz);
  const events = await fetchCalendarEvents(accessToken, timeMin, timeMax);
  const rows = events
    .map((e) => mapEventToScheduleItem(e, tz, today))
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .map((m) => ({ user_id: userId, date: today, start_min: m.start_min, end_min: m.end_min, title: m.title, source: "google-calendar" }));

  // Replace only previously-synced gcal rows for today; manual items untouched.
  // Check the delete before inserting so a swallowed error can't duplicate rows.
  const { error: delErr } = await admin
    .from("schedule_items")
    .delete()
    .eq("user_id", userId)
    .eq("date", today)
    .eq("source", "google-calendar");
  if (delErr) throw new Error("Couldn't refresh Google Calendar events. Try again.");
  if (rows.length > 0) {
    const { error: insErr } = await admin.from("schedule_items").insert(rows);
    if (insErr) throw new Error("Couldn't import Google Calendar events. Try again.");
  }

  await admin
    .from("connected_sources")
    .update({ last_sync: new Date().toISOString(), status: "connected" })
    .eq("user_id", userId)
    .eq("provider", "google-calendar");

  revalidatePath("/");
  revalidatePath("/account");
  return { count: rows.length };
}
