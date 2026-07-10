import type { Habit, Task, StreakState, HeldPoints } from "@dashboard/types";
import { score } from "./score";
import { mult } from "./rank";
import { rolloverDay } from "./rollover";

/**
 * Day settlement (P4) — the server-authoritative "freeze a finished day" step that
 * composes the P1 primitives into everything the nightly rollover must persist:
 * the frozen daily_records row, the advanced streak state, the carried-forward
 * Held-Points bucket, and the rank-point delta. Pure + deterministic.
 *
 * Order of operations (spec §6/§8):
 *   1. score() the day's habits/tasks → base net, gate, would-be-held.
 *   2. rolloverDay() resolves the INCOMING held bucket: released (decayed) if the
 *      gate opened, else expired; and computes the bucket to carry to tomorrow.
 *   3. Released held points join the day's net BEFORE the streak multiplier.
 *   4. positive = net > 0 → advance the matching streak counter; the multiplier
 *      uses the extended streak length; rankDelta = net × multiplier.
 */

export interface SettleInput {
  habits: Habit[];
  tasks: Task[];
  streak: StreakState;
  /** The Held-Points bucket carried into this day (from the prior day). */
  incomingHeld: HeldPoints | null;
  /** The day being settled (YYYY-MM-DD). */
  date: string;
}

export interface DailyRecord {
  habitsDone: number;
  habitsPlanned: number;
  tasksDone: number;
  tasksPlanned: number;
  gateOpen: boolean;
  /** Net incl. any released held points (pre-multiplier). */
  netScore: number;
  mult: number;
  rankDelta: number;
  heldIn: number;
  heldReleased: number;
  posStreak: number;
  negStreak: number;
}

export interface SettleResult {
  record: DailyRecord;
  /** Streak/best to write back to the profile. */
  newStreak: StreakState;
  /** Held-Points bucket to carry into the next day. */
  outgoingHeld: HeldPoints | null;
  /** Rank-point change to add to lifetime points (may be negative). */
  rankDelta: number;
  released: number;
}

export function settleDay({ habits, tasks, streak, incomingHeld, date }: SettleInput): SettleResult {
  const s = score({ habits, tasks, streak });
  const roll = rolloverDay({
    incoming: incomingHeld,
    gateOpenedToday: s.gate,
    todayHeldRaw: s.held,
    today: date,
  });

  const released = roll.released;
  const net = s.net + released;
  const positive = net > 0;
  const streakLen = positive ? streak.posStreakPrev + 1 : streak.negStreakPrev + 1;
  const posStreak = positive ? streakLen : 0;
  const negStreak = positive ? 0 : streakLen;
  const m = mult(streakLen);
  const rankDelta = net * m;
  const bestStreak = Math.max(streak.bestStreak, posStreak);

  return {
    record: {
      habitsDone: s.hDone,
      habitsPlanned: s.hPlanned,
      tasksDone: s.tDone,
      tasksPlanned: s.tPlanned,
      gateOpen: s.gate,
      netScore: net,
      mult: m,
      rankDelta,
      heldIn: incomingHeld?.status === "active" ? incomingHeld.amount : 0,
      heldReleased: released,
      posStreak,
      negStreak,
    },
    newStreak: { posStreakPrev: posStreak, negStreakPrev: negStreak, bestStreak },
    outgoingHeld: roll.outgoing,
    rankDelta,
    released,
  };
}
