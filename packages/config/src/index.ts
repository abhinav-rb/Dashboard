/**
 * Tunable constants for the SynapseOS ranked-points system.
 *
 * Every "magic number" from the design handoff lives here so the mechanic can be
 * retuned without touching engine logic. Values mirror the authoritative spec:
 * design_handoff_daily_dashboard/spec/points-ranking-system.md (v0.3, §10).
 *
 * The spec explicitly marks the multiplier step, held-points decay, and grace
 * window as tunable, and flags a loss/gain asymmetry (worst day -250 vs best
 * +212.5). Centralizing them here is what makes that retuning safe.
 */

export const SCORING = {
  /** Points per completed habit. 5 x 20 = 100 possible (spec §2). */
  HABIT_POINTS: 20,
  /** Hard cap on active daily habits (spec §2, enforced in UI + DB). */
  MAX_HABITS: 5,
  /** Every day starts at this deficit (spec §2). */
  DAILY_DEFICIT: -100,
  /** Daily task-point pool, split evenly across planned tasks (spec §3). */
  TASK_POOL: 60,
  /** Flat bonus when 100% of planned tasks are done AND the gate is open (spec §3). */
  ALL_TASKS_BONUS: 25,
  /** Streak multiplier: min(CAP, BASE + STEP x (len - 1)) (spec §5). */
  MULT_BASE: 1.0,
  MULT_STEP: 0.15,
  MULT_CAP: 2.5,
  /** Held-points overnight decay when the gate reopens (spec §8). */
  HELD_DECAY: 0.5,
  /**
   * Days of grace before a held-points bucket expires (spec §8).
   * NOTE: `rolloverDay` implements the spec's exact 1-day grace *structurally* — a
   * bucket never survives a second closed day — so this constant is currently fixed
   * at 1. Supporting other values needs bucket-age tracking + a spec for multi-day
   * decay (spec §8 flags grace as tunable but only defines the 1-day behavior).
   */
  HELD_GRACE_DAYS: 1,
} as const;

/**
 * The 8-rank ladder (spec §9 / §10.1), lowest (Rank 8) to highest (Rank 1).
 * `t2`/`t1` are the III->II and II->I tier thresholds; `end` completes the rank.
 * Ceiling is SINGULARITY - I at 6,600. (Thresholds are unchanged; only the
 * display names differ from the original spec.)
 */
export const RANKS = [
  { r: 8, name: "DORMANT", start: 0, t2: 50, t1: 150, end: 300 },
  { r: 7, name: "SPARK", start: 300, t2: 375, t1: 525, end: 750 },
  { r: 6, name: "SIGNAL", start: 750, t2: 850, t1: 1050, end: 1350 },
  { r: 5, name: "SYNAPSE", start: 1350, t2: 1475, t1: 1725, end: 2100 },
  { r: 4, name: "NEXUS", start: 2100, t2: 2250, t1: 2550, end: 3000 },
  { r: 3, name: "OVERCLOCK", start: 3000, t2: 3175, t1: 3525, end: 4050 },
  { r: 2, name: "ASCENDANT", start: 4050, t2: 4250, t1: 4650, end: 5250 },
  { r: 1, name: "SINGULARITY", start: 5250, t2: 5475, t1: 5925, end: 6600 },
] as const;

/** The absolute Rank-Point ceiling (SINGULARITY - I). */
export const RANK_CEILING = 6600;

/** Progress meter weighting: habits vs tasks, 50/50 (spec §10.5). */
export const PROGRESS_WEIGHTS = { habits: 0.5, tasks: 0.5 } as const;

/** Default daily health targets (from the prototype's Health tab). */
export const HEALTH_TARGETS = {
  calories: 2200,
  protein: 140,
  steps: 10000,
  sleep: 100,
  carbs: 300,
  fat: 90,
  fiber: 28,
} as const;

/** Motion durations (ms) from the design handoff. */
export const MOTION = {
  DIAL_EASE_MS: 650,
  POINTS_COUNT_MS: 500,
  FIRST_MOUNT_MS: 1300,
} as const;

export type RankRow = (typeof RANKS)[number];
