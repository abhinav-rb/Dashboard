"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { limitByKey, RULES } from "@/lib/security/rate-limit";

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("unauthenticated");
  return { supabase, user };
}

// User-owned tables that are safe to export verbatim (no secrets).
const EXPORT_TABLES = ["profiles", "goals", "habits", "habit_completions", "tasks", "schedule_items", "health_metrics", "journal_entries", "daily_records", "points_ledger"] as const;

/**
 * Privacy: export ALL of the signed-in user's data as JSON (a data-portability
 * right). Secret columns (encrypted tokens/keys in connected_sources /
 * ai_credentials) are excluded — only their non-secret metadata is included.
 */
export async function exportMyData(): Promise<{ json: string }> {
  const { user } = await requireUser();
  const rl = await limitByKey(`export:${user.id}`, RULES.api);
  if (rl.limited) throw new Error("Too many requests — try again in a moment.");

  const admin = createAdminClient();
  const out: Record<string, unknown> = { exportedAt: new Date().toISOString(), userId: user.id, email: user.email };
  for (const t of EXPORT_TABLES) {
    const col = t === "profiles" ? "id" : "user_id";
    const { data } = await admin.from(t).select("*").eq(col, user.id);
    out[t] = data ?? [];
  }
  // Secret tables: metadata only — never export the encrypted tokens/keys.
  const { data: sources } = await admin.from("connected_sources").select("provider, status, meta, last_sync").eq("user_id", user.id);
  out.connected_sources = sources ?? [];
  const { data: ai } = await admin.from("ai_credentials").select("provider, model, status, last_verified_at").eq("user_id", user.id);
  out.ai_credentials = ai ?? [];

  return { json: JSON.stringify(out, null, 2) };
}

export type DeleteState = { error?: string };

/**
 * Privacy: permanently delete the signed-in user's account. Deleting the auth
 * user cascades (FK ON DELETE CASCADE) to every user-owned row. Guarded by an
 * explicit "DELETE" confirmation and rate-limited.
 */
export async function deleteMyAccount(_prev: DeleteState, formData: FormData): Promise<DeleteState> {
  const { supabase, user } = await requireUser();
  if (String(formData.get("confirm") ?? "").trim().toUpperCase() !== "DELETE") {
    return { error: 'Type DELETE to confirm.' };
  }
  const rl = await limitByKey(`delete:${user.id}`, RULES.auth);
  if (rl.limited) return { error: "Too many attempts — try again later." };

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return { error: "Couldn't delete the account. Try again." };

  await supabase.auth.signOut();
  redirect("/login?deleted=1");
}
