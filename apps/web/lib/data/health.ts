import "server-only";
import { createClient } from "@/lib/supabase/server";
import { HEALTH_TARGETS } from "@dashboard/config";
import { todayKey } from "./home";

const addDays = (key: string, n: number): string => {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d!));
  dt.setUTCDate(dt.getUTCDate() + n);
  return dt.toISOString().slice(0, 10);
};
const wkday = (key: string): string => {
  const [y, m, d] = key.split("-").map(Number);
  return ["S", "M", "T", "W", "T", "F", "S"][new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay()]!;
};

export interface HealthMetricsRow {
  calories: number | null;
  protein: number | null;
  steps: number | null;
  sleep: number | null;
  carbs: number | null;
  fat: number | null;
  fiber: number | null;
}

export interface HealthData {
  date: string;
  today: string;
  isToday: boolean;
  metrics: HealthMetricsRow | null;
  week: { label: string; steps: number; isSel: boolean }[];
  targets: typeof HEALTH_TARGETS;
}

export async function getHealth(dateArg?: string): Promise<HealthData | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", user.id).single();
  const today = todayKey(profile?.timezone ?? "UTC");
  const date = dateArg && /^\d{4}-\d{2}-\d{2}$/.test(dateArg) ? dateArg : today;
  const from = addDays(date, -6);

  const [{ data: row }, { data: week }] = await Promise.all([
    supabase.from("health_metrics").select("calories, protein, steps, sleep, carbs, fat, fiber").eq("date", date).maybeSingle(),
    supabase.from("health_metrics").select("date, steps").gte("date", from).lte("date", date),
  ]);

  const stepsByDate = new Map<string, number>();
  for (const r of week ?? []) stepsByDate.set(r.date, r.steps ?? 0);
  const weekArr = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(from, i);
    return { label: wkday(d), steps: stepsByDate.get(d) ?? 0, isSel: d === date };
  });

  return { date, today, isToday: date === today, metrics: row, week: weekArr, targets: HEALTH_TARGETS };
}
