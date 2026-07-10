import "server-only";
import { createClient } from "@/lib/supabase/server";
import { rankInfo } from "@dashboard/engine";
import type { RankInfo } from "@dashboard/types";

export interface HeaderData {
  email: string;
  lifetimePoints: number;
  rank: RankInfo;
  posStreak: number;
  bestStreak: number;
}

/** Lightweight per-tab header state (rank chip + streak). */
export async function getHeader(): Promise<HeaderData | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("lifetime_points, pos_streak, best_streak")
    .eq("id", user.id)
    .single();
  const pts = profile?.lifetime_points ?? 3315;
  return {
    email: user.email ?? "",
    lifetimePoints: pts,
    rank: rankInfo(pts),
    posStreak: profile?.pos_streak ?? 0,
    bestStreak: profile?.best_streak ?? 0,
  };
}
