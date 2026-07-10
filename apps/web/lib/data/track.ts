import "server-only";
import { createClient } from "@/lib/supabase/server";
import { todayKey } from "./home";

const addDays = (key: string, n: number): string => {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d!));
  dt.setUTCDate(dt.getUTCDate() + n);
  return dt.toISOString().slice(0, 10);
};
const dow = (key: string): number => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay(); // 0=Sun
};

export interface HeatCell {
  date: string | null; // null = leading blank
  completion: number | null; // null = no record that day
  isToday: boolean;
}

export interface TrackData {
  today: string;
  cells: HeatCell[];
  stats: { currentStreak: number; bestStreak: number; avgCompletion: number; lifetimePoints: number; daysLogged: number };
}

export async function getTrack(): Promise<TrackData | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone, pos_streak, best_streak, lifetime_points")
    .eq("id", user.id)
    .single();
  const today = todayKey(profile?.timezone ?? "UTC");
  const start = addDays(today, -29);

  const { data: records } = await supabase
    .from("daily_records")
    .select("date, habits_done, habits_planned, tasks_done, tasks_planned")
    .gte("date", start)
    .lte("date", today);

  const completionByDate = new Map<string, number>();
  for (const r of records ?? []) {
    const hp = r.habits_planned ? r.habits_done / r.habits_planned : 0;
    const tp = r.tasks_planned ? r.tasks_done / r.tasks_planned : 0;
    completionByDate.set(r.date, Math.round((hp * 0.5 + tp * 0.5) * 100));
  }

  const cells: HeatCell[] = [];
  for (let i = 0; i < dow(start); i++) cells.push({ date: null, completion: null, isToday: false });
  for (let i = 0; i < 30; i++) {
    const date = addDays(start, i);
    cells.push({
      date,
      completion: completionByDate.has(date) ? completionByDate.get(date)! : null,
      isToday: date === today,
    });
  }

  const logged = [...completionByDate.values()];
  const avg = logged.length ? Math.round(logged.reduce((a, b) => a + b, 0) / logged.length) : 0;

  return {
    today,
    cells,
    stats: {
      currentStreak: profile?.pos_streak ?? 0,
      bestStreak: profile?.best_streak ?? 0,
      avgCompletion: avg,
      lifetimePoints: profile?.lifetime_points ?? 3315,
      daysLogged: logged.length,
    },
  };
}
