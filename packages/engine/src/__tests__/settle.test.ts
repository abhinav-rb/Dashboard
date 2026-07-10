import { describe, it, expect } from "vitest";
import { settleDay } from "../settle";
import type { Habit, Task, HeldPoints } from "@dashboard/types";

const habits = (done: number, planned = 5): Habit[] =>
  Array.from({ length: planned }, (_, i) => ({ name: `h${i}`, done: i < done }));
const tasks = (done: number, planned: number): Task[] =>
  Array.from({ length: planned }, (_, i) => ({ name: `t${i}`, tag: "X", done: i < done }));
const streak = (pos: number, neg: number, best = 0) => ({
  posStreakPrev: pos,
  negStreakPrev: neg,
  bestStreak: best,
});
const D = "2026-07-07";

describe("settleDay — day settlement (spec §6/§8)", () => {
  it("perfect day, streak day 1 → +85, pos streak advances, best updates", () => {
    const r = settleDay({ habits: habits(5), tasks: tasks(4, 4), streak: streak(0, 0), incomingHeld: null, date: D });
    expect(r.record.netScore).toBe(85);
    expect(r.rankDelta).toBeCloseTo(85, 10);
    expect(r.newStreak.posStreakPrev).toBe(1);
    expect(r.newStreak.negStreakPrev).toBe(0);
    expect(r.newStreak.bestStreak).toBe(1);
    expect(r.outgoingHeld).toBeNull();
  });

  it("perfect day on a 10-day positive streak → ×2.5 = +212.5", () => {
    const r = settleDay({ habits: habits(5), tasks: tasks(4, 4), streak: streak(10, 0, 10), incomingHeld: null, date: D });
    expect(r.record.mult).toBeCloseTo(2.5, 10);
    expect(r.rankDelta).toBeCloseTo(212.5, 10);
    expect(r.newStreak.posStreakPrev).toBe(11);
    expect(r.newStreak.bestStreak).toBe(11);
  });

  it("gate-closed day banks a Held bucket for tomorrow and resets pos streak", () => {
    // 3/5 habits, 2/2 tasks done → would-be 60 pool + 25 bonus = 85 held; net −40.
    const r = settleDay({ habits: habits(3), tasks: tasks(2, 2), streak: streak(4, 0, 6), incomingHeld: null, date: D });
    expect(r.record.gateOpen).toBe(false);
    expect(r.record.netScore).toBe(-40);
    expect(r.outgoingHeld).toEqual({ amount: 85, originDate: D, status: "active" });
    expect(r.newStreak.posStreakPrev).toBe(0);
    expect(r.newStreak.negStreakPrev).toBe(1);
    expect(r.newStreak.bestStreak).toBe(6); // unchanged
  });

  it("§8 RELEASE: gate reopens next day → prior 85 decays to 42.5 and joins the net (pre-multiplier)", () => {
    const incoming: HeldPoints = { amount: 85, originDate: "2026-07-06", status: "active" };
    // 5/5 habits, 0 tasks → base net 0; +42.5 released → net 42.5, positive.
    const r = settleDay({ habits: habits(5), tasks: [], streak: streak(0, 3), incomingHeld: incoming, date: D });
    expect(r.released).toBeCloseTo(42.5, 10);
    expect(r.record.netScore).toBeCloseTo(42.5, 10);
    expect(r.record.gateOpen).toBe(true);
    expect(r.rankDelta).toBeCloseTo(42.5, 10); // positive streak day 1 → ×1.0
    expect(r.newStreak.posStreakPrev).toBe(1);
    expect(r.outgoingHeld).toBeNull(); // bucket consumed
  });

  it("§8 EXPIRE: gate stays closed → prior bucket vanishes, today's own held becomes the new bucket", () => {
    const incoming: HeldPoints = { amount: 85, originDate: "2026-07-06", status: "active" };
    // 4/5 habits (gate closed), 1/1 task done → would-be 60 + 25 = 85 held today.
    const r = settleDay({ habits: habits(4), tasks: tasks(1, 1), streak: streak(0, 2), incomingHeld: incoming, date: D });
    expect(r.released).toBe(0);
    expect(r.record.heldIn).toBe(85);
    expect(r.outgoingHeld).toEqual({ amount: 85, originDate: D, status: "active" });
    expect(r.newStreak.negStreakPrev).toBe(3);
  });

  it("nothing done on a long negative streak → capped ×2.5 loss of −250", () => {
    const r = settleDay({ habits: habits(0), tasks: [], streak: streak(0, 14), incomingHeld: null, date: D });
    expect(r.record.netScore).toBe(-100);
    expect(r.rankDelta).toBeCloseTo(-250, 10);
    expect(r.newStreak.negStreakPrev).toBe(15);
  });
});
