import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export interface SourceStatus {
  provider: string;
  status: string;
  meta: Record<string, unknown>;
  lastSync: string | null;
}

/** connected_sources is server-only (0003); read via admin, scoped to this user. */
export async function getSources(): Promise<SourceStatus[]> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return [];
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const admin = createAdminClient();
  const { data } = await admin
    .from("connected_sources")
    .select("provider, status, meta, last_sync")
    .eq("user_id", user.id);
  return (data ?? []).map((s) => ({ provider: s.provider, status: s.status, meta: s.meta ?? {}, lastSync: s.last_sync }));
}
