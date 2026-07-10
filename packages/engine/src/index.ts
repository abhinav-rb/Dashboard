/**
 * @dashboard/engine — the pure, framework- and DB-free core of the ranked-points
 * system. Reused by web, desktop, and a future iOS client. Every function maps to
 * the authoritative spec: design_handoff_daily_dashboard/spec/points-ranking-system.md.
 *
 * P0 (now): mult, rankInfo, score, computeProgress — faithful ports of the
 *           prototype's per-day logic (§10).
 * P1 (next): rolloverDay (§8 held-points across days) + the golden-test suite
 *            asserting the spec's worked examples (§6, §8).
 */

export { mult, rankInfo } from "./rank";
export { score, type ScoreInput } from "./score";
export { computeProgress } from "./progress";
export { rolloverDay, type RolloverInput, type RolloverResult } from "./rollover";
export {
  settleDay,
  type SettleInput,
  type SettleResult,
  type DailyRecord,
} from "./settle";

// Re-export config + types so consumers can import everything from one place.
export * from "@dashboard/types";
export { SCORING, RANKS, RANK_CEILING, HEALTH_TARGETS, MOTION } from "@dashboard/config";
