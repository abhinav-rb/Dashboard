"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { aiCredentialInput } from "@/lib/security/validate";
import { encryptSecret } from "@/lib/crypto";
import { verifyCredential } from "@/lib/ai/adapters";

/**
 * BYOK credential management (P7). The encrypted key is written with the admin
 * client (ai_credentials is server-only per migration 0003) but ALWAYS scoped to
 * the authenticated user's id from their session — never client-supplied.
 */
async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("unauthenticated");
  return user.id;
}

export type AiConnectState = { error?: string; ok?: boolean };

export async function connectAI(_prev: AiConnectState, formData: FormData): Promise<AiConnectState> {
  const raw = {
    provider: String(formData.get("provider") ?? ""),
    model: String(formData.get("model") ?? ""),
    baseUrl: (formData.get("baseUrl") as string) || undefined,
    apiKey: String(formData.get("apiKey") ?? ""),
  };
  const parsed = aiCredentialInput.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const userId = await requireUser();

  // Validate the key with a real (cheap) call BEFORE storing it, so we never
  // save an unusable credential. The key is redacted from any error we surface.
  try {
    await verifyCredential({
      provider: parsed.data.provider,
      model: parsed.data.model,
      apiKey: parsed.data.apiKey,
      baseUrl: parsed.data.baseUrl ?? null,
    });
  } catch (e) {
    const detail = (e as Error).message.split(parsed.data.apiKey).join("***");
    return { error: `Could not verify credentials — ${detail}` };
  }

  const admin = createAdminClient();
  await admin.from("ai_credentials").upsert(
    {
      user_id: userId,
      provider: parsed.data.provider,
      model: parsed.data.model,
      base_url: parsed.data.baseUrl ?? null,
      api_key_enc: encryptSecret(parsed.data.apiKey),
      status: "connected",
      last_verified_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  revalidatePath("/ai");
  return { ok: true };
}

export async function disconnectAI(): Promise<void> {
  const userId = await requireUser();
  const admin = createAdminClient();
  await admin.from("ai_credentials").delete().eq("user_id", userId);
  revalidatePath("/ai");
}
