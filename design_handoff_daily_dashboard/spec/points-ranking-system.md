# Points & Ranking System — Daily Dashboard

> Companion spec to PRD Section 6.8 (Ranked / Points System) and 6.11 (AI goal appraisal).
> Status: Draft v0.3 — numbers below are concrete defaults, not final.
>
> **v0.3 changes (as built in the HTML prototype `Daily Dashboard.dc.html`):**
> - The 8 ranks now have **names** (see §9). Lowest→highest: Subhuman, Chud, Chadling, Truly Inspired, High Tier Human, Divine Intervention, Low Tier God, Him.
> - The full 8-rank ladder is shown on the Account tab (previously a ±2 window around the current rank).
> - See §10 "As-built implementation notes" for exactly how the prototype computes and animates these values.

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

**8 ranks, numbered Rank 8 (lowest) → Rank 1 (highest).** Each rank has 3 sub-tiers, **III → II → I**, III being the entry tier and I being the top of that rank.

**Rank names (as built):**

| Rank | Name | Point range |
|---|---|---|
| Rank 8 (lowest) | **Subhuman** | 0 – 299 |
| Rank 7 | **Chud** | 300 – 749 |
| Rank 6 | **Chadling** | 750 – 1,349 |
| Rank 5 | **Truly Inspired** | 1,350 – 2,099 |
| Rank 4 | **High Tier Human** | 2,100 – 2,999 |
| Rank 3 | **Divine Intervention** | 3,000 – 4,049 |
| Rank 2 | **Low Tier God** | 4,050 – 5,249 |
| Rank 1 (highest) | **Him** | 5,250 – 6,600 |

The Account tab renders the full ladder (Rank 1 at top → Rank 8 at bottom) with the user's current rank highlighted and badged "YOU". The numeric skeleton below is unchanged.

Rank is based on **current** Rank Points total (not a high-water mark), so a bad slump can demote a user out of a tier, and even out of a rank.

**Two layers of increasing difficulty:**
- Each **rank's** total point width grows by 150 as you go up (Rank 8 = 300 pts wide, Rank 1 = 1,350 pts wide) — climbing the ladder gets harder overall.
- **Within each rank**, the three sub-tiers aren't equal — they're split **1 : 2 : 3** (III : II : I). Moving III→II costs twice as much as reaching III in the first place, and II→I costs three times as much. So the stretch right before a rank-up is deliberately the hardest part of that rank.

| Rank | Segment sizes (III / II / I) | III starts at | II starts at | I starts at | Rank complete at |
|---|---|---|---|---|---|
| Rank 8 | 50 / 100 / 150 | 0 | 50 | 150 | 300 |
| Rank 7 | 75 / 150 / 225 | 300 | 375 | 525 | 750 |
| Rank 6 | 100 / 200 / 300 | 750 | 850 | 1,050 | 1,350 |
| Rank 5 | 125 / 250 / 375 | 1,350 | 1,475 | 1,725 | 2,100 |
| Rank 4 | 150 / 300 / 450 | 2,100 | 2,250 | 2,550 | 3,000 |
| Rank 3 | 175 / 350 / 525 | 3,000 | 3,175 | 3,525 | 4,050 |
| Rank 2 | 200 / 400 / 600 | 4,050 | 4,250 | 4,650 | 5,250 |
| Rank 1 | 225 / 450 / 675 | 5,250 | 5,475 | 5,925 | 6,600 |

- Rank Points floor at **0** — total never displays negative; a user at the bottom just sits at Rank 8 - III / 0.
- **Rank 1 - I is the current ceiling** (6,600 pts).

---

## 10. As-built implementation notes (from the HTML prototype)

These describe exactly how `Daily Dashboard.dc.html` computes and displays the system, so the behavior can be reproduced verbatim in the target codebase. All logic lives in the prototype's `Component` class; the sections below map to its methods.

### 10.1 Rank lookup — `rankInfo(points)`
Given a lifetime Rank-Point total, returns the current rank, tier, in-tier progress %, and the amount to the next tier/rank:
1. Clamp points to `>= 0`.
2. Walk the `RANKS` table (Rank 8 → Rank 1); the current rank is the first whose `end` exceeds the total.
3. Within the rank, pick the tier by the `t2`/`t1` thresholds: below `t2` → **III**, below `t1` → **II**, else **I**.
4. Progress % = position within the current tier's `[start,end)` span. `toNext` = points remaining to the next tier boundary (or to the next rank when in tier I).
5. At/above 6,600 the rank is pinned to **Him – I**, progress 100%, label "MAX RANK".

The `RANKS` constant (drives both the badge and the Account ladder):

```js
RANKS = [
  { r:8, name:'SUBHUMAN',            start:0,    t2:50,   t1:150,  end:300 },
  { r:7, name:'CHUD',                start:300,  t2:375,  t1:525,  end:750 },
  { r:6, name:'CHADLING',            start:750,  t2:850,  t1:1050, end:1350 },
  { r:5, name:'TRULY INSPIRED',      start:1350, t2:1475, t1:1725, end:2100 },
  { r:4, name:'HIGH TIER HUMAN',     start:2100, t2:2250, t1:2550, end:3000 },
  { r:3, name:'DIVINE INTERVENTION', start:3000, t2:3175, t1:3525, end:4050 },
  { r:2, name:'LOW TIER GOD',        start:4050, t2:4250, t1:4650, end:5250 },
  { r:1, name:'HIM',                 start:5250, t2:5475, t1:5925, end:6600 },
];
```

### 10.2 Daily scoring — `score()`
Pure function of the current day's habit and task arrays. Returns everything the "Today's Score" ledger renders:
- `hPts = (# habits done) × 20`; `deficit = −100`.
- `gate = (# habits done) >= 5`.
- `perTask = 60 / (# tasks planned)`; `taskRaw = perTask × (# tasks done)`.
- `allTasks = every planned task done`; `bonusRaw = allTasks ? 25 : 0`.
- If the Gate is **open**: `taskEarned = taskRaw`, `bonus = bonusRaw`, `held = 0`.
- If the Gate is **closed**: `taskEarned = 0`, `bonus = 0`, `held = taskRaw + bonusRaw` (this is the amount that would go into the Held bucket, per §8).
- `net = hPts + deficit + taskEarned + bonus`.
- `positive = net > 0`; streak length = the relevant prior streak + 1; `m = mult(streakLen)`; `change = net × m`.

> **Prototype scope:** the prototype scores **only the current day** (habit/task toggles are live for today; past/future dates render read-only with a "scoring runs on the current day only" note). It does **not** persist day-over-day history, so §8 Held Points and the streak counters are seeded from static demo state (`posStreakPrev`, `negStreakPrev`, `bestStreak`). Production must persist a per-day record and carry streaks + the Held bucket forward across days.

### 10.3 Streak multiplier — `mult(len)`
`min(2.5, 1 + 0.15 × (max(1, len) − 1))` — matches the §5 table exactly.

### 10.4 Lifetime points shown
`livePts() = basePts() + score().change`, where `basePts()` is the seeded lifetime total (`startPoints` prop, default **3,315**). The big number in the banner/Account counts up to this value.

### 10.5 Progress meter — `computeProgress()` + `animateDial()`
- Value = `round((habitsDoneFraction × 0.5 + tasksDoneFraction × 0.5) × 100)` — habits and tasks weighted 50/50.
- Displayed on the central radial dial **and** the horizontal "Day's Progress" bar.
- **Animation:** whenever the value changes (habit/task toggled, add/remove) it eases from the old value to the new one via `requestAnimationFrame`, cubic ease-out, ~650 ms (`animateDial`). It does **not** snap. The lifetime-points counter animates the same way (~500 ms) via `animateDisp`. On first mount the dial counts up from 0 (~1,300 ms).

### 10.6 What's driven by real state vs. demo data
- **Live/interactive:** today's habits & tasks (toggle, add, delete, rename — habits capped at 5), the derived score ledger, rank badge, progress dial, schedule editing, journal entries per day, source connect/disconnect.
- **Static demo data (wire to real sources in production):** streak counters & best streak, the 30-day completion heatmap (uses a deterministic pseudo-random `completionFor(y,m,d)`), Health metrics for non-today dates (`healthFor`), the Track trend line charts, and the AI conversation.
