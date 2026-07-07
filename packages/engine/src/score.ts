import { SCORING } from "@dashboard/config";
import type { Habit, Task, StreakState, ScoreResult } from "@dashboard/types";
import { mult } from "./rank";

export interface ScoreInput {
  habits: Habit[];
  tasks: Task[];
  streak: StreakState;
}

/**
 * Daily scoring — spec §6 / §10.2. Pure function of the day's habits, tasks, and
 * prior streak state. Ported verbatim from the prototype `score()`.
 *
 * NOTE (flagged product question): the Gate opens only at `hDone >= MAX_HABITS`
 * (5), exactly as the prototype does. A user who configures FEWER than 5 habits
 * can therefore never open the Gate. Faithful to the handoff, but worth a product
 * decision in production (e.g. gate on "all planned habits done" instead).
 *
 * Held-points RELEASE from a prior day is not applied here — that is the job of
 * rolloverDay() (spec §8), which feeds released points into a day before this
 * multiplier is applied. See rollover.ts (P1).
 */
export function score({ habits, tasks, streak }: ScoreInput): ScoreResult {
  const hPlanned = habits.length;
  const hDone = habits.filter((h) => h.done).length;
  const hPts = hDone * SCORING.HABIT_POINTS;
  const deficit = SCORING.DAILY_DEFICIT;
  const gate = hDone >= SCORING.MAX_HABITS;

  const tPlanned = tasks.length;
  const tDone = tasks.filter((t) => t.done).length;
  const perTask = tPlanned > 0 ? SCORING.TASK_POOL / tPlanned : 0;
  const taskRaw = perTask * tDone;
  const allTasks = tPlanned > 0 && tDone === tPlanned;
  const bonusRaw = allTasks ? SCORING.ALL_TASKS_BONUS : 0;

  const taskEarned = gate ? taskRaw : 0;
  const bonus = gate ? bonusRaw : 0;
  const held = gate ? 0 : taskRaw + bonusRaw;

  const net = hPts + deficit + taskEarned + bonus;
  const positive = net > 0;
  const streakLen = positive ? streak.posStreakPrev + 1 : streak.negStreakPrev + 1;
  const m = mult(streakLen);
  const change = net * m;

  return {
    hPlanned,
    hDone,
    hPts,
    gate,
    tPlanned,
    tDone,
    perTask,
    taskEarned,
    allTasks,
    bonus,
    held,
    net,
    positive,
    streakLen,
    m,
    change,
  };
}
