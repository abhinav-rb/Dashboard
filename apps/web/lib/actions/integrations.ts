"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { encryptSecret, decryptSecret } from "@/lib/crypto";
import { assertSafeBaseUrl } from "@/lib/security/validate";
import { syncCanvasTodo } from "@/lib/integrations/canvas";
import { syncGoogleCalendarForUser, SYNC_DAYS } from "@/lib/integrations/gcal-sync";
import { syncGoogleHealthForUser } from "@/lib/integrations/google-health";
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
 * Manual "SYNC" — pulls the upcoming week of Google Calendar events into
 * schedule_items (source google-calendar), refreshing the token if needed.
 * Non-destructive to manual items. Shares its engine with the nightly auto-sync.
 */
export async function syncGoogleCalendar(): Promise<{ count: number }> {
  const userId = await requireUser();
  const admin = createAdminClient();
  const { data: profile } = await admin.from("profiles").select("timezone").eq("id", userId).single();
  const r = await syncGoogleCalendarForUser(admin, userId, profile?.timezone ?? "UTC", SYNC_DAYS);
  revalidatePath("/");
  revalidatePath("/account");
  return r;
}

/**
 * Manual "SYNC" — pulls today's Google Health metrics (steps/sleep/calories from
 * a Fitbit or Pixel Watch) into health_metrics. Manual entries take precedence.
 * Returns which fields were written.
 */
export async function syncGoogleHealth(): Promise<{ fields: string[] }> {
  const userId = await requireUser();
  const admin = createAdminClient();
  const { data: profile } = await admin.from("profiles").select("timezone").eq("id", userId).single();
  const r = await syncGoogleHealthForUser(admin, userId, profile?.timezone ?? "UTC");
  revalidatePath("/health");
  revalidatePath("/account");
  return r;
}
