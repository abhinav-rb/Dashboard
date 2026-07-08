import "server-only";
import { createClient } from "@/lib/supabase/server";
import { score, computeProgress, rankInfo } from "@dashboard/engine";
import type { ScoreResult, RankInfo } from "@dashboard/types";

/** Today's date key (YYYY-MM-DD) in the user's timezone. */
export function todayKey(timezone = "UTC"): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(new Date());
}

export interface HomeHabit {
  id: string;
  name: string;
  position: number;
  done: boolean;
}
export interface HomeTask {
  id: string;
  name: string;
  tag: string;
  done: boolean;
}

export interface HomeScheduleItem {
  id: string;
  /** Minutes from midnight. */
  start: number;
  end: number;
  title: string;
  tag: string;
  done: boolean;
}

export interface HomeData {
  email: string;
  /** Selected date (YYYY-MM-DD). */
  date: string;
  /** The user's real "today" in their timezone. */
  today: string;
  isToday: boolean;
  timezone: string;
  habits: HomeHabit[];
  tasks: HomeTask[];
  schedule: HomeScheduleItem[];
  lifetimePoints: number;
  streak: { posStreakPrev: number; negStreakPrev: number; bestStreak: number };
  /** Derived, server-side, from real data — never persisted here (that's P4). */
  score: ScoreResult;
  progress: number;
  rank: RankInfo;
}

/**
 * Loads the current user's HOME state for today and derives the score/progress/rank
 * server-side via @dashboard/engine. Returns null when unauthenticated (the local
 * scaffold with no backend, or a signed-out request — middleware normally redirects).
 */
export async function getHomeData(dateArg?: string): Promise<HomeData | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return null;
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone, lifetime_points, pos_streak, neg_streak, best_streak")
    .eq("id", user.id)
    .single();

  const timezone = profile?.timezone ?? "UTC";
  const today = todayKey(timezone);
  // Selected date drives which day's data loads; must be a valid YYYY-MM-DD.
  const date = dateArg && /^\d{4}-\d{2}-\d{2}$/.test(dateArg) ? dateArg : today;
  const isToday = date === today;

  const [{ data: habitRows }, { data: completions }, { data: taskRows }, { data: scheduleRows }] =
    await Promise.all([
      supabase.from("habits").select("id, name, position").eq("active", true).order("position"),
      supabase.from("habit_completions").select("habit_id, done").eq("date", date),
      supabase.from("tasks").select("id, name, tag, done, position").eq("date", date).order("position"),
      supabase
        .from("schedule_items")
        .select("id, start_min, end_min, title, tag, done")
        .eq("date", date)
        .order("start_min"),
    ]);

  const habits: HomeHabit[] = (habitRows ?? []).map((h) => ({
    id: h.id,
    name: h.name,
    position: h.position,
    done: completions?.find((c) => c.habit_id === h.id)?.done ?? false,
  }));
  const tasks: HomeTask[] = (taskRows ?? []).map((t) => ({
    id: t.id,
    name: t.name,
    tag: t.tag ?? "",
    done: t.done,
  }));
  const schedule: HomeScheduleItem[] = (scheduleRows ?? []).map((e) => ({
    id: e.id,
    start: e.start_min,
    end: e.end_min,
    title: e.title,
    tag: e.tag ?? "",
    done: e.done,
  }));

  const streak = {
    posStreakPrev: profile?.pos_streak ?? 0,
    negStreakPrev: profile?.neg_streak ?? 0,
    bestStreak: profile?.best_streak ?? 0,
  };
  const lifetimePoints = profile?.lifetime_points ?? 3315;
  const s = score({ habits, tasks, streak });

  return {
    email: user.email ?? "",
    date,
    today,
    isToday,
    timezone,
    habits,
    tasks,
    schedule,
    lifetimePoints,
    streak,
    score: s,
    progress: computeProgress(habits, tasks),
    rank: rankInfo(lifetimePoints + s.change),
  };
}
