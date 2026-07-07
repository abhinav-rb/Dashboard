import { describe, it, expect } from "vitest";
import { computeProgress } from "../progress";
import type { Habit, Task } from "@dashboard/types";

const habits = (done: number, planned: number): Habit[] =>
  Array.from({ length: planned }, (_, i) => ({ name: `h${i}`, done: i < done }));
const tasks = (done: number, planned: number): Task[] =>
  Array.from({ length: planned }, (_, i) => ({ name: `t${i}`, tag: "X", done: i < done }));

describe("computeProgress() — 50/50 habits/tasks (spec §10.5)", () => {
  it("matches the prototype default: 4/5 habits + 2/4 tasks = 65%", () => {
    expect(computeProgress(habits(4, 5), tasks(2, 4))).toBe(65);
  });

  it("is 100 when everything is done", () => {
    expect(computeProgress(habits(5, 5), tasks(3, 3))).toBe(100);
  });

  it("is 0 when nothing is done", () => {
    expect(computeProgress(habits(0, 5), tasks(0, 4))).toBe(0);
  });

  it("treats an empty list as zero contribution (no NaN)", () => {
    expect(computeProgress([], [])).toBe(0);
    // habits 2/4 = 0.5 weighted 0.5, tasks empty = 0 → 25%.
    expect(computeProgress(habits(2, 4), [])).toBe(25);
  });
});
