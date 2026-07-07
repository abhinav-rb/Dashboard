import { SCORING } from "@dashboard/config";
import type { HeldPoints } from "@dashboard/types";

/**
 * Nightly held-points rollover — spec §8. NOT in the prototype (it fakes
 * cross-day history), so this is net-new production logic reserved for P1.
 *
 * The §8 state machine, to implement + golden-test in P1:
 *   - Gate CLOSED on day D: that day's blocked task/bonus/appraisal points become
 *     a Held bucket carried into D+1.
 *   - Gate OPENS on D+1: the prior bucket decays by HELD_DECAY (50%) and the
 *     decayed amount is released into D+1's earnings BEFORE that day's streak
 *     multiplier is applied.
 *   - Gate STAYS CLOSED on D+1: the prior bucket expires (deleted); D+1's own
 *     blocked points become the new bucket (grace resets, never stacks).
 */
export interface RolloverInput {
  /** The bucket carried in from the previous day (if any). */
  incoming: HeldPoints | null;
  /** Whether today's gate opened (all habits done). */
  gateOpenedToday: boolean;
  /** Points today would hold if its own gate is closed. */
  todayHeldRaw: number;
  /** Today's date key (YYYY-MM-DD). */
  today: string;
}

export interface RolloverResult {
  /** Amount released into today's earnings (pre-multiplier). */
  released: number;
  /** The bucket to carry into tomorrow. */
  outgoing: HeldPoints | null;
}

export function rolloverDay({
  incoming,
  gateOpenedToday,
  todayHeldRaw,
  today,
}: RolloverInput): RolloverResult {
  // Only an "active" bucket with a positive amount can be released or expire.
  const carried = incoming && incoming.status === "active" ? Math.max(0, incoming.amount) : 0;

  if (gateOpenedToday) {
    // §8 step 2 — the prior bucket decays by HELD_DECAY overnight and the decayed
    // amount is RELEASED into today's earnings (the caller adds it BEFORE applying
    // today's streak multiplier). The bucket is consumed, so nothing carries forward.
    // When the gate is open, today itself holds nothing new (score().held === 0).
    return { released: carried * SCORING.HELD_DECAY, outgoing: null };
  }

  // §8 step 3 — the gate stayed closed: the prior bucket EXPIRES (deleted, not
  // released, never decayed a second time). Today's own blocked points become a
  // fresh bucket for tomorrow — the one-day grace resets, it does not stack.
  const outgoing: HeldPoints | null =
    todayHeldRaw > 0 ? { amount: todayHeldRaw, originDate: today, status: "active" } : null;

  return { released: 0, outgoing };
}
