"use server";

/**
 * The Action Layer (BUILD_PLAN §5, §3) — the single server-authoritative path for
 * every HOME mutation. The UI (and, later, the AI agent) both go through THESE
 * functions. Rules enforced here for all callers:
 *   - the user must be authenticated;
 *   - every input is validated (zod);
 *   - all writes go through the user-scoped, RLS-enforced client (never service_role);
 *   - rank points are NEVER written here — they are derived server-side (see
 *     lib/data/home.ts) and only committed by the nightly rollover (P4).
 */

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { SCORING } from "@dashboard/config";
import { createClient } from "@/lib/supabase/server";
import { habitInput, taskInput, scheduleItemInput, dateKey } from "@/lib/security/validate";

const uuid = z.string().uuid();
const habitName = habitInput.shape.name;

async function authed() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("unauthenticated");
  return { supabase, userId: user.id };
}

// ---------- habits ----------

export async function toggleHabit(habitId: string, date: string) {
  const id = uuid.parse(habitId);
  const d = dateKey.parse(date);
  const { supabase, userId } = await authed();

  const { data: existing } = await supabase
    .from("habit_completions")
    .select("id, done")
    .eq("habit_id", id)
    .eq("date", d)
    .maybeSingle();

  if (existing) {
    await supabase.from("habit_completions").update({ done: !existing.done }).eq("id", existing.id);
  } else {
    await supabase
      .from("habit_completions")
      .insert({ user_id: userId, habit_id: id, date: d, done: true });
  }
  revalidatePath("/");
}

export async function addHabit(name: string) {
  const n = habitName.parse(name);
  const { supabase, userId } = await authed();

  const { count } = await supabase
    .from("habits")
    .select("*", { count: "exact", head: true })
    .eq("active", true);
  if ((count ?? 0) >= SCORING.MAX_HABITS) throw new Error("habit cap reached (max 5)");

  await supabase.from("habits").insert({ user_id: userId, name: n, position: count ?? 0 });
  revalidatePath("/");
  revalidatePath("/account");
}

export async function removeHabit(habitId: string) {
  const id = uuid.parse(habitId);
  const { supabase } = await authed();
  await supabase.from("habits").delete().eq("id", id); // RLS scopes to owner
  revalidatePath("/");
  revalidatePath("/account");
}

export async function renameHabit(habitId: string, name: string) {
  const id = uuid.parse(habitId);
  const n = habitName.parse(name);
  const { supabase } = await authed();
  await supabase.from("habits").update({ name: n }).eq("id", id);
  revalidatePath("/");
  revalidatePath("/account");
}

// ---------- tasks ----------

export async function addTask(input: { name: string; date: string; tag?: string }) {
  const parsed = taskInput.parse(input);
  const { supabase, userId } = await authed();
  await supabase.from("tasks").insert({
    user_id: userId,
    name: parsed.name,
    date: parsed.date,
    tag: parsed.tag ?? null,
  });
  revalidatePath("/");
}

export async function toggleTask(taskId: string) {
  const id = uuid.parse(taskId);
  const { supabase } = await authed();
  const { data: existing } = await supabase
    .from("tasks")
    .select("id, done")
    .eq("id", id)
    .maybeSingle();
  if (existing) await supabase.from("tasks").update({ done: !existing.done }).eq("id", id);
  revalidatePath("/");
}

export async function removeTask(taskId: string) {
  const id = uuid.parse(taskId);
  const { supabase } = await authed();
  await supabase.from("tasks").delete().eq("id", id);
  revalidatePath("/");
}

// ---------- schedule ----------

export async function addScheduleItem(input: {
  date: string;
  startMin: number;
  endMin: number;
  title: string;
  tag?: string;
}) {
  const p = scheduleItemInput.parse(input);
  const { supabase, userId } = await authed();
  await supabase.from("schedule_items").insert({
    user_id: userId,
    date: p.date,
    start_min: p.startMin,
    end_min: p.endMin,
    title: p.title,
    tag: p.tag ?? null,
  });
  revalidatePath("/");
}

export async function toggleScheduleItem(id: string) {
  const sid = uuid.parse(id);
  const { supabase } = await authed();
  const { data: existing } = await supabase
    .from("schedule_items")
    .select("id, done")
    .eq("id", sid)
    .maybeSingle();
  if (existing) await supabase.from("schedule_items").update({ done: !existing.done }).eq("id", sid);
  revalidatePath("/");
}

export async function updateScheduleTitle(id: string, title: string) {
  const sid = uuid.parse(id);
  const t = habitName.parse(title);
  const { supabase } = await authed();
  await supabase.from("schedule_items").update({ title: t }).eq("id", sid);
  revalidatePath("/");
}

export async function removeScheduleItem(id: string) {
  const sid = uuid.parse(id);
  const { supabase } = await authed();
  await supabase.from("schedule_items").delete().eq("id", sid);
  revalidatePath("/");
}
