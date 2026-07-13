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

export interface TrendPoint {
  date: string;
  completion: number | null; // null = no record that day (charted as a gap)
  points: number; // rank points earned that day (0 if none)
}

export interface HabitConsistency {
  name: string;
  consistency: number; // % of eligible days completed (0–100)
  streak: number; // current consecutive-day streak
}

export interface TrackData {
  today: string;
  cells: HeatCell[];
  trend: TrendPoint[];
  habits: HabitConsistency[];
  stats: { currentStreak: number; bestStreak: number; avgCompletion: number; lifetimePoints: number; daysLogged: number };
}

const WINDOW = 30;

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
  const start = addDays(today, -(WINDOW - 1));

  const [{ data: records }, { data: ledger }, { data: habits }, { data: completions }] = await Promise.all([
    supabase
      .from("daily_records")
      .select("date, habits_done, habits_planned, tasks_done, tasks_planned")
      .gte("date", start)
      .lte("date", today),
    supabase.from("points_ledger").select("date, amount").gte("date", start).lte("date", today),
    supabase.from("habits").select("id, name, position, created_at").eq("active", true).order("position"),
    supabase.from("habit_completions").select("habit_id, date, done").eq("done", true).gte("date", start).lte("date", today),
  ]);

  // completion % per day (same 50/50 formula as HOME)
  const completionByDate = new Map<string, number>();
  for (const r of records ?? []) {
    const hp = r.habits_planned ? r.habits_done / r.habits_planned : 0;
    const tp = r.tasks_planned ? r.tasks_done / r.tasks_planned : 0;
    completionByDate.set(r.date, Math.round((hp * 0.5 + tp * 0.5) * 100));
  }

  // rank points earned per day (sum of every ledger entry that day)
  const pointsByDate = new Map<string, number>();
  for (const l of ledger ?? []) pointsByDate.set(l.date, (pointsByDate.get(l.date) ?? 0) + Number(l.amount));

  // heatmap cells (Sun–Sat, leading blanks)
  const cells: HeatCell[] = [];
  for (let i = 0; i < dow(start); i++) cells.push({ date: null, completion: null, isToday: false });
  for (let i = 0; i < WINDOW; i++) {
    const date = addDays(start, i);
    cells.push({
      date,
      completion: completionByDate.has(date) ? completionByDate.get(date)! : null,
      isToday: date === today,
    });
  }

  // trend series (one entry per day in the window)
  const trend: TrendPoint[] = [];
  for (let i = 0; i < WINDOW; i++) {
    const date = addDays(start, i);
    trend.push({
      date,
      completion: completionByDate.has(date) ? completionByDate.get(date)! : null,
      points: pointsByDate.get(date) ?? 0,
    });
  }

  // per-habit consistency + current streak
  const doneSet = new Set<string>();
  for (const c of completions ?? []) doneSet.add(`${c.habit_id}|${c.date}`);
  const habitStats: HabitConsistency[] = (habits ?? []).map((h) => {
    // eligible days = window days on/after the habit was created (never penalize pre-existence)
    const created = (h.created_at as string).slice(0, 10);
    let eligible = 0;
    let completed = 0;
    for (let i = 0; i < WINDOW; i++) {
      const date = addDays(start, i);
      if (date < created) continue;
      eligible++;
      if (doneSet.has(`${h.id}|${date}`)) completed++;
    }
    // current streak: consecutive completed days ending today (grace: an
    // incomplete *today* doesn't break it — the day isn't over yet)
    let streak = 0;
    let cursor = doneSet.has(`${h.id}|${today}`) ? today : addDays(today, -1);
    while (doneSet.has(`${h.id}|${cursor}`)) {
      streak++;
      cursor = addDays(cursor, -1);
    }
    return { name: h.name, consistency: eligible ? Math.round((completed / eligible) * 100) : 0, streak };
  });

  const logged = [...completionByDate.values()];
  const avg = logged.length ? Math.round(logged.reduce((a, b) => a + b, 0) / logged.length) : 0;

  return {
    today,
    cells,
    trend,
    habits: habitStats,
    stats: {
      currentStreak: profile?.pos_streak ?? 0,
      bestStreak: profile?.best_streak ?? 0,
      avgCompletion: avg,
      lifetimePoints: profile?.lifetime_points ?? 0,
      daysLogged: logged.length,
    },
  };
}
