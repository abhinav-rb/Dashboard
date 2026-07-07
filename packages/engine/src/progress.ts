import { PROGRESS_WEIGHTS } from "@dashboard/config";
import type { Habit, Task } from "@dashboard/types";

/**
 * Day's Progress meter value (0-100) — spec §10.5.
 * Habits and tasks weighted 50/50. Ported from the prototype `computeProgress()`.
 */
export function computeProgress(habits: Habit[], tasks: Task[]): number {
  const hp = habits.length ? habits.filter((h) => h.done).length / habits.length : 0;
  const tp = tasks.length ? tasks.filter((t) => t.done).length / tasks.length : 0;
  return Math.round((hp * PROGRESS_WEIGHTS.habits + tp * PROGRESS_WEIGHTS.tasks) * 100);
}
