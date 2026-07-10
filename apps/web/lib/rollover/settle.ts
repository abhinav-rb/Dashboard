import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { settleDay } from "@dashboard/engine";
import type { HeldPoints } from "@dashboard/types";

/**
 * The nightly rollover (P4). For every user, freezes each finished day (from the
 * last settled day up to their local "yesterday") into daily_records + points_ledger
 * and advances the profile's streaks / lifetime points / Held-Points bucket.
 *
 * Server-authoritative: runs with the service-role client, so it can write the
 * client-unwritable tables. Idempotent — a day becomes the new "last settled" once
 * written, so it is never re-processed (re-running does nothing).
 */

const MAX_CATCHUP_DAYS = 90;

function todayInTz(tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
}
function addDays(key: string, n: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d!));
  dt.setUTCDate(dt.getUTCDate() + n);
  return dt.toISOString().slice(0, 10);
}

export interface RolloverResult {
  usersProcessed: number;
  daysSettled: number;
}

export async function settleDueDays(admin: SupabaseClient): Promise<RolloverResult> {
  const { data: profiles } = await admin
    .from("profiles")
    .select("id, timezone, lifetime_points, pos_streak, neg_streak, best_streak, held_amount, held_origin, created_at");

  let usersProcessed = 0;
  let daysSettled = 0;

  for (const p of profiles ?? []) {
    usersProcessed++;
    const tz = p.timezone || "UTC";
    const yesterday = addDays(todayInTz(tz), -1);

    const { data: last } = await admin
      .from("daily_records")
      .select("date")
      .eq("user_id", p.id)
      .order("date", { ascending: false })
      .limit(1)
      .maybeSingle();

    const createdDay = String(p.created_at ?? "").slice(0, 10) || yesterday;
    let start = last?.date ? addDays(last.date, 1) : createdDay;
    const earliest = addDays(yesterday, -(MAX_CATCHUP_DAYS - 1));
    if (start < earliest) start = earliest;
    if (start > yesterday) continue; // nothing due

    let pos = p.pos_streak ?? 0;
    let neg = p.neg_streak ?? 0;
    let best = p.best_streak ?? 0;
    let life = p.lifetime_points ?? 0;
    let held: HeldPoints | null =
      (p.held_amount ?? 0) > 0 ? { amount: p.held_amount, originDate: p.held_origin, status: "active" } : null;

    for (let day = start; day <= yesterday; day = addDays(day, 1)) {
      const [{ data: habitRows }, { data: comps }, { data: taskRows }] = await Promise.all([
        admin.from("habits").select("id").eq("user_id", p.id).eq("active", true),
        admin.from("habit_completions").select("habit_id, done").eq("user_id", p.id).eq("date", day),
        admin.from("tasks").select("done").eq("user_id", p.id).eq("date", day),
      ]);

      const habits = (habitRows ?? []).map((h) => ({
        name: h.id,
        done: comps?.find((c) => c.habit_id === h.id)?.done ?? false,
      }));
      const tasks = (taskRows ?? []).map((t) => ({ name: "", tag: "", done: t.done }));

      const r = settleDay({
        habits,
        tasks,
        streak: { posStreakPrev: pos, negStreakPrev: neg, bestStreak: best },
        incomingHeld: held,
        date: day,
      });

      await admin.from("daily_records").upsert(
        {
          user_id: p.id,
          date: day,
          habits_done: r.record.habitsDone,
          habits_planned: r.record.habitsPlanned,
          tasks_done: r.record.tasksDone,
          tasks_planned: r.record.tasksPlanned,
          gate_open: r.record.gateOpen,
          net_score: r.record.netScore,
          mult: r.record.mult,
          rank_delta: r.record.rankDelta,
          held_in: r.record.heldIn,
          held_released: r.record.heldReleased,
          pos_streak: r.record.posStreak,
          neg_streak: r.record.negStreak,
        },
        { onConflict: "user_id,date" },
      );

      await admin.from("points_ledger").insert({
        user_id: p.id,
        date: day,
        kind: "daily_net",
        amount: r.rankDelta,
        reason: `net ${r.record.netScore} × ${r.record.mult.toFixed(2)}`,
      });
      if (r.released > 0) {
        await admin.from("points_ledger").insert({
          user_id: p.id,
          date: day,
          kind: "held_release",
          amount: 0,
          reason: `released ${r.released} held points into the day`,
        });
      }

      pos = r.newStreak.posStreakPrev;
      neg = r.newStreak.negStreakPrev;
      best = r.newStreak.bestStreak;
      life = Math.max(0, life + r.rankDelta);
      held = r.outgoingHeld;
      daysSettled++;
    }

    await admin
      .from("profiles")
      .update({
        pos_streak: pos,
        neg_streak: neg,
        best_streak: best,
        lifetime_points: Math.round(life),
        held_amount: held?.amount ?? 0,
        held_origin: held?.originDate ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", p.id);
  }

  return { usersProcessed, daysSettled };
}
