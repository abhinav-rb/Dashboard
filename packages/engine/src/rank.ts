import { RANKS, RANK_CEILING, SCORING } from "@dashboard/config";
import type { RankInfo } from "@dashboard/types";

/**
 * Streak multiplier — spec §5 / §10.3.
 * min(CAP, BASE + STEP x (max(1, len) - 1)).
 */
export function mult(len: number): number {
  return Math.min(
    SCORING.MULT_CAP,
    SCORING.MULT_BASE + SCORING.MULT_STEP * (Math.max(1, len) - 1),
  );
}

/**
 * Rank lookup — spec §10.1.
 * Given a lifetime Rank-Point total, returns the rank, tier, in-tier %, and the
 * amount to the next tier/rank. Ported verbatim from the prototype `rankInfo()`.
 */
export function rankInfo(ptsRaw: number): RankInfo {
  const p = Math.max(0, ptsRaw);

  // The current rank is the first whose `end` exceeds the total (walk 8 -> 1).
  let R: (typeof RANKS)[number] = RANKS[RANKS.length - 1]!;
  for (const r of RANKS) {
    if (p < r.end) {
      R = r;
      break;
    }
  }

  let tier: RankInfo["tier"];
  let ts: number;
  let te: number;
  if (p < R.t2) {
    tier = "III";
    ts = R.start;
    te = R.t2;
  } else if (p < R.t1) {
    tier = "II";
    ts = R.t2;
    te = R.t1;
  } else {
    tier = "I";
    ts = R.t1;
    te = R.end;
  }

  const capped = p >= RANK_CEILING;
  const pct = capped ? 100 : Math.max(0, Math.min(100, ((p - ts) / (te - ts)) * 100));
  const toNext = capped ? 0 : Math.max(0, Math.ceil(te - p));

  let nextLabel: string;
  if (capped) nextLabel = "MAX RANK";
  else if (tier === "III") nextLabel = "TO TIER II";
  else if (tier === "II") nextLabel = "TO TIER I";
  // Tier I: the next boundary is the rank above — except the top rank (r=1,
  // SINGULARITY), whose only boundary ahead is the 6,600 ceiling. The prototype
  // emitted a bogus "TO RANK 0" for r=1 tier I below the cap; fixed here per spec
  // §9/§10.1 (there is no Rank 0). Verified 2026-07-06.
  else if (R.r > 1) nextLabel = "TO RANK " + (R.r - 1);
  else nextLabel = "TO MAX RANK";

  return { r: R.r, name: R.name, tier, pct, toNext, nextLabel, start: R.start, end: R.end };
}
