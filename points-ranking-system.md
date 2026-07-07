# Points & Ranking System — Daily Dashboard

> Companion spec to PRD Section 6.8 (Ranked / Points System) and 6.11 (AI goal appraisal).
> Status: Draft v0.2 — numbers below are concrete defaults, not final.

---

## 1. Two Currencies

The system runs on two separate numbers that feed into each other:

| Currency | Resets? | Purpose |
|---|---|---|
| **Daily Net Score** | Every day, starts at a negative baseline | Determines whether *today* was a "positive" or "negative" day → drives streaks |
| **Rank Points** | Never (lifetime, cumulative) | Determines current Rank/Tier. Increases or decreases each day by that day's (multiplied) Daily Net Score, plus any Goal Appraisal awards |

Rank Points can go **down** as well as up — a bad negative streak can demote you a tier. This is intentional: it's what makes the negative multiplier mean something (see §5).

---

## 2. Daily Habits — the Gate

- Up to **5 habits/day**.
- Each completed habit = **20 points** (5 × 20 = **100 points** possible from habits).
- Every day starts at a **Daily Deficit of −100 points**.
- **Habit points always count**, regardless of how many you complete — there's no gate on habit points themselves. Completing 3/5 habits still gives you 60 points of offset.
- **The Gate:** Task points and Goal Appraisal points do **not** count toward today's score **unless all 5 habits are completed that day.** Complete 4/5 habits and finish every task on your list — those task points still don't count yet (see §8 for what happens to them instead of just vanishing).

This means:
- All 5 habits done → exactly cancels the deficit (100 − 100 = 0). You're at **breakeven**, not positive yet.
- Getting to positive requires the gate open **and** at least some task completion on top.

## 3. Daily Tasks — a Finite Pool

Tasks are unlimited in count, so they can't be worth a fixed amount each — otherwise a user could rack up infinite points by adding trivial tasks. Instead, tasks draw from a **fixed daily pool**:

- **Task Point Pool = 60 points/day (max)**, only unlockable if the Gate is open.
- Pool splits evenly across however many tasks are planned that day: `points per task = 60 ÷ (tasks planned today)`.
- Only *completed* tasks pay out their share. Finish all your tasks → you earn the full 60. Finish half → you earn 30.
- **Completion bonus:** if 100% of the day's planned tasks are completed (and the Gate is open), add a flat **+25 points**.

This is what rewards "did you finish everything," independent of how many tasks you happened to set.

## 4. The Daily Ceiling (finite, pre-multiplier)

| Source | Max points |
|---|---|
| Habits (5/5) | +100 |
| Daily Deficit | −100 |
| Task Pool (all tasks done) | +60 |
| All-Tasks-Complete Bonus | +25 |
| **Max possible Daily Net Score** | **+85** |
| **Min possible Daily Net Score** (0 habits, gate closed) | **−100** |

So no matter how many tasks someone adds, the most a single day can be worth *before streak multipliers* is **+85**.

## 5. Streak Multipliers

Two mutually exclusive streak counters. A day is exactly one of:
- **Positive day**: Daily Net Score **> 0**
- **Negative day**: Daily Net Score **≤ 0** (includes the breakeven/0 case — habits-only days don't extend a positive streak)

A positive day resets the negative counter to 0 and increments the positive counter (and vice versa).

**Multiplier formula (same shape for both directions):**

```
multiplier(streak_length) = min(2.5, 1.0 + 0.15 × (streak_length − 1))
```

| Streak length (days) | Multiplier |
|---|---|
| 1 | 1.00× |
| 2 | 1.15× |
| 3 | 1.30× |
| 5 | 1.60× |
| 7 | 1.90× |
| 10 | 2.35× |
| **11+** | **2.50× (cap)** |

- **Positive streak** → multiplies today's *positive* Daily Net Score.
- **Negative streak** → multiplies the *magnitude of today's loss*.

> **Tunable:** the 0.15/day step and the 11-day-to-cap pacing are placeholders.

> **Asymmetry flag:** worst single day = −100 × 2.5 = **−250**; best single day = +85 × 2.5 = **+212.5**. Losses can currently outweigh gains at the extremes.

## 6. Putting It Together — Daily Net Score

```
Daily Net Score = Habit Points − 100
                  + (Task Pool Points + Completion Bonus)   [only if Gate is open]
                  + (Released Held Points, if any — see §8)

Rank Points change for the day = Daily Net Score × applicable streak multiplier
```

### Worked examples

| Scenario | Habits | Gate | Tasks | Net (pre-mult) | Streak | Mult | Rank Pts change |
|---|---|---|---|---|---|---|---|
| Perfect day, streak day 1 | 5/5 | open | 4/4 done | +85 | pos, day 1 | 1.00× | **+85** |
| Perfect day, streak day 11 | 5/5 | open | 4/4 done | +85 | pos, day 11 | 2.50× | **+212.5** |
| Habits only, no tasks done | 5/5 | open | 0/3 done | 0 | negative-streak day (net ≤ 0) | — | **0** |
| Habits incomplete, tasks all done anyway | 3/5 | **closed** | 2/2 done | −40 | neg, day 3 | 1.30× | **−52** |
| Nothing done, 15th bad day in a row | 0/5 | closed | — | −100 | neg, day 15 (capped) | 2.50× | **−250** |

## 7. Goal Appraisal (AI)

The only other source of Rank Points, per the PRD's AI assistant (6.11.3).

- When the user completes a goal, the AI assistant appraises it and assigns a point value, added directly to Rank Points.
- **Same Gate applies:** appraisal points earned on a Gate-closed day don't get credited immediately — they go into the same Held Points bucket as blocked task points (see §8), with the same decay-then-expire treatment.
- Goal points are a flat, one-time award and are **not** run through the streak multiplier — they're an achievement bonus, not a daily earning.
- Suggested starting rubric for the AI (to refine separately as part of assistant prompt design):

| Goal size | Point range |
|---|---|
| Small | 50 – 150 |
| Medium | 150 – 400 |
| Large | 400 – 1,000 |
| Major milestone | 1,000+ (case-by-case) |

## 8. Held Points — Decay & Expiry

When the Gate is closed, blocked Task Pool points, the Completion Bonus, and any Goal Appraisal points aren't just discarded — they go into a **Held Points bucket** with a single day of grace:

1. **Day the Gate is closed:** compute what the task/goal points *would have been* worth. Instead of crediting them, put that amount into the Held Points bucket.
2. **Next day, if the Gate opens** (all 5 habits completed): the bucket **decays by 50%** overnight, and the decayed amount is released — added into that day's task/goal earnings *before* the streak multiplier is applied, so it can still ride a positive-streak bonus.
3. **Next day, if the Gate stays closed:** the bucket **expires and is deleted** — it does not decay a second time or carry any further. That day's own blocked earnings become the new Held Points bucket for the following day (i.e., the grace period resets, it doesn't stack).

So there's exactly **one day of grace, at half value**, to open the Gate and recover blocked points. Miss that window and they're gone for good.

**Example:**
- Day 1: 3/5 habits (Gate closed), but both planned tasks finished — task pool + bonus would've been 85 points. That 85 goes into Held Points.
- Day 2, if the user completes all 5 habits: the 85 decays to **42.5**, added on top of Day 2's own task earnings before that day's multiplier is applied.
- Day 2, if the user again falls short: the 85 **disappears entirely**. Whatever Day 2 itself blocked becomes the new held amount going into Day 3.

> **Tunable:** 50% decay and one day of grace are starting values — could be loosened (e.g., two days of grace) or tightened (steeper decay) once you see how often people actually miss the gate.

## 9. Ranks

**8 ranks, numbered Rank 8 (lowest) → Rank 1 (highest).** Each rank has 3 sub-tiers, **III → II → I**, III being the entry tier and I being the top of that rank. Names/badges TBD later — this is purely the numeric skeleton.

Rank is based on **current** Rank Points total (not a high-water mark), so a bad slump can demote a user out of a tier, and even out of a rank.

**Two layers of increasing difficulty:**
- Each **rank's** total point width grows by 150 as you go up (Rank 8 = 300 pts wide, Rank 1 = 1,350 pts wide) — climbing the ladder gets harder overall.
- **Within each rank**, the three sub-tiers aren't equal — they're split **1 : 2 : 3** (III : II : I). Moving III→II costs twice as much as reaching III in the first place, and II→I costs three times as much. So the stretch right before a rank-up is deliberately the hardest part of that rank.

| Rank | Segment sizes (III / II / I) | III starts at | II starts at | I starts at | Rank complete at |
|---|---|---|---|---|---|
| Subhuman | 50 / 100 / 150 | 0 | 50 | 150 | 300 |
| Chud | 75 / 150 / 225 | 300 | 375 | 525 | 750 |
| Chadling | 100 / 200 / 300 | 750 | 850 | 1,050 | 1,350 |
| Truly Inspired | 125 / 250 / 375 | 1,350 | 1,475 | 1,725 | 2,100 |
| High Teir Human | 150 / 300 / 450 | 2,100 | 2,250 | 2,550 | 3,000 |
| Divine Intervention | 175 / 350 / 525 | 3,000 | 3,175 | 3,525 | 4,050 |
| Low Tier God | 200 / 400 / 600 | 4,050 | 4,250 | 4,650 | 5,250 |
| Him | 225 / 450 / 675 | 5,250 | 5,475 | 5,925 | 6,600 |

- Rank Points floor at **0** — total never displays negative; a user at the bottom just sits at Rank 8 - III / 0.
- **Rank 1 - I is the current ceiling** (6,600 pts).
