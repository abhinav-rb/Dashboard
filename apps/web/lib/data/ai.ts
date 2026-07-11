import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export interface AiStatus {
  connected: boolean;
  provider?: string;
  model?: string;
}

export async function getAiStatus(): Promise<AiStatus> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return { connected: false };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { connected: false };

  // ai_credentials is server-only (0003); read via admin, scoped to this user.
  const admin = createAdminClient();
  const { data } = await admin
    .from("ai_credentials")
    .select("provider, model, status")
    .eq("user_id", user.id)
    .maybeSingle();
  return data ? { connected: data.status === "connected", provider: data.provider, model: data.model } : { connected: false };
}
