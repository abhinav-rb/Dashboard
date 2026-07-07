import { describe, it, expect } from "vitest";
import { score } from "../score";
import type { Habit, Task, StreakState } from "@dashboard/types";

const habits = (done: number, planned = 5): Habit[] =>
  Array.from({ length: planned }, (_, i) => ({ name: `h${i}`, done: i < done }));
const tasks = (done: number, planned: number): Task[] =>
  Array.from({ length: planned }, (_, i) => ({ name: `t${i}`, tag: "X", done: i < done }));
const streak = (pos: number, neg: number): StreakState => ({
  posStreakPrev: pos,
  negStreakPrev: neg,
  bestStreak: 0,
});

describe("score() — spec §6 worked examples", () => {
  it("Perfect day, streak day 1 → +85", () => {
    const s = score({ habits: habits(5), tasks: tasks(4, 4), streak: streak(0, 0) });
    expect(s.gate).toBe(true);
    expect(s.net).toBe(85);
    expect(s.streakLen).toBe(1);
    expect(s.m).toBeCloseTo(1.0, 10);
    expect(s.change).toBeCloseTo(85, 10);
  });

  it("Perfect day, streak day 11 (capped) → +212.5", () => {
    const s = score({ habits: habits(5), tasks: tasks(4, 4), streak: streak(10, 0) });
    expect(s.net).toBe(85);
    expect(s.streakLen).toBe(11);
    expect(s.m).toBeCloseTo(2.5, 10);
    expect(s.change).toBeCloseTo(212.5, 10);
  });

  it("Habits only, no tasks done → 0 (breakeven is a negative-streak day)", () => {
    const s = score({ habits: habits(5), tasks: tasks(0, 3), streak: streak(5, 0) });
    expect(s.gate).toBe(true);
    expect(s.net).toBe(0);
    expect(s.positive).toBe(false);
    expect(s.change).toBeCloseTo(0, 10);
  });

  it("Habits incomplete, tasks all done anyway (gate closed) → −52", () => {
    const s = score({ habits: habits(3), tasks: tasks(2, 2), streak: streak(0, 2) });
    expect(s.gate).toBe(false);
    expect(s.taskEarned).toBe(0);
    expect(s.bonus).toBe(0);
    expect(s.held).toBe(85); // 60 pool + 25 bonus, diverted to the Held bucket
    expect(s.net).toBe(-40);
    expect(s.streakLen).toBe(3);
    expect(s.m).toBeCloseTo(1.3, 10);
    expect(s.change).toBeCloseTo(-52, 10);
  });

  it("Nothing done, 15th bad day (capped) → −250", () => {
    const s = score({ habits: habits(0), tasks: [], streak: streak(0, 14) });
    expect(s.gate).toBe(false);
    expect(s.net).toBe(-100);
    expect(s.streakLen).toBe(15);
    expect(s.m).toBeCloseTo(2.5, 10);
    expect(s.change).toBeCloseTo(-250, 10);
  });
});

describe("score() — gate & task-pool mechanics (spec §2 / §3)", () => {
  it("habit points always count, independent of the gate (3/5 → 60 offset)", () => {
    const s = score({ habits: habits(3), tasks: [], streak: streak(0, 0) });
    expect(s.hPts).toBe(60);
    expect(s.gate).toBe(false);
    expect(s.net).toBe(-40); // 60 − 100
  });

  it("splits the 60-pt pool evenly and pays only completed shares", () => {
    // Gate open (5/5); 3 of 6 tasks done → perTask 10, taskEarned 30, no bonus.
    const s = score({ habits: habits(5), tasks: tasks(3, 6), streak: streak(0, 0) });
    expect(s.perTask).toBeCloseTo(10, 10);
    expect(s.taskEarned).toBeCloseTo(30, 10);
    expect(s.allTasks).toBe(false);
    expect(s.bonus).toBe(0);
    expect(s.net).toBeCloseTo(30, 10);
  });

  it("adds the +25 all-tasks bonus only when every planned task is done", () => {
    const s = score({ habits: habits(5), tasks: tasks(4, 4), streak: streak(0, 0) });
    expect(s.allTasks).toBe(true);
    expect(s.bonus).toBe(25);
  });

  it("diverts would-be task + bonus into 'held' when the gate is closed", () => {
    const s = score({ habits: habits(4), tasks: tasks(2, 2), streak: streak(0, 0) });
    expect(s.gate).toBe(false);
    expect(s.taskEarned).toBe(0);
    expect(s.bonus).toBe(0);
    expect(s.held).toBe(85);
  });

  it("handles zero planned tasks without dividing by zero", () => {
    const s = score({ habits: habits(5), tasks: [], streak: streak(0, 0) });
    expect(s.perTask).toBe(0);
    expect(s.taskEarned).toBe(0);
    expect(s.allTasks).toBe(false);
    expect(s.net).toBe(0);
  });
});
