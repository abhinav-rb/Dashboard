# Handoff: Daily Dashboard — "Home Base"

## Overview
Daily Dashboard is a single-screen personal productivity app ("home base") that unifies habits, tasks, a day schedule, health metrics, journaling, an AI assistant, and a gamified **ranked points system** into one glanceable console. This bundle covers the full prototype: a six-tab console (HOME · WRITE · TRACK · HEALTH · AI · ACCOUNT) with the ranked/points engine fully implemented.

---

## ⚠️ Two things to know before you start

1. **These HTML files are a design reference, not shippable code.** The prototype is built as a self-contained HTML "Design Component" running on the bundled `support.js` runtime. Do **not** ship it or copy its markup into production. Recreate the design in the target codebase's own environment (React/Vue/SwiftUI/native) using its established components, styling, and state libraries — or, if no environment exists yet, pick the most appropriate framework (Desktop-first per the PRD) and build it there. Port the scoring/ranking *logic* closely (it's spec'd in `spec/points-ranking-system.md` §10); reimplement the *UI* idiomatically.

2. **The prototype fakes cross-day history — production must persist it.** The prototype only scores the **current day** and seeds streaks, Held Points, the 30-day heatmap, and historical Health stats from static/deterministic demo data. It does not save anything day-over-day. Production must persist a **per-day record** (habit/task completion, daily net score, streak state, and the Held-Points bucket) so streaks and the §8 one-day Held-Points grace carry forward correctly, and so the heatmap/trends/history read real data.

---

## About the Design Files
The files in this bundle are **design references created in HTML** — a working prototype that shows the intended look, layout, and interaction behavior. **They are not production code to copy directly.** The task is to **recreate this design in the target codebase's existing environment** (React, Vue, SwiftUI, native, etc.), using its established components, styling patterns, and state/data libraries. If no environment exists yet, choose the most appropriate framework for the project (the PRD names Desktop-first as Phase 1, iOS as Phase 2) and implement there.

The prototype is a self-contained "Design Component" (`.dc.html`) that runs against the included `support.js` runtime. You do not need to adopt that runtime — read the logic to understand behavior, then reimplement it idiomatically. The scoring/ranking logic (in the component's `Component` class) is the part worth porting closely; it's the product's core mechanic and is spec'd precisely in `spec/points-ranking-system.md` §10.

## Fidelity
**High-fidelity (hifi).** Final colors, typography, spacing, and interactions are all specified. Recreate the UI closely, but substitute your codebase's own component primitives and design tokens where they exist. The aesthetic is a deliberate "tactical / HUD console" theme (dark, monospace, cyan/violet accents, circuit-board motifs); treat that as the intended visual direction, not a placeholder.

## Screenshots
Reference captures of each tab are in `screenshots/` (full-console width):
- `01-home.png` — HOME: rank banner, date strip, progress dial, habits/tasks, score ledger, schedule
- `02-write.png` — WRITE: entry editor (title + body + mood + SEND) and per-day entries
- `03-track.png` — TRACK: 30-day completion heatmap + trend charts
- `04-health.png` — HEALTH: date-browsable metrics, weekly steps, macros
- `05-ai.png` — AI: assistant chat + quick actions
- `06-account.png` — ACCOUNT: profile, linked apps, scoring model, full 8-rank ladder, habit manager

---

## Design Tokens

**Colors**
| Token | Hex | Use |
|---|---|---|
| bg (page) | `#04050a` | App background |
| bg (console) | `#06070c` | Console panel base |
| panel | `#0b0f19` | Card / module surfaces |
| line | `rgba(95,175,255,.18)` | Hairline borders, dividers |
| cyan (`--cy`) | `#5fd0ff` | Primary accent, active states, points |
| violet (`--vi`) | `#b48cff` | Secondary accent, tasks, rank |
| magenta (`--mag`) | `#ff66e0` | Streak, selected states |
| green (`--grn`) | `#3df0a0` | Positive/gate-open, >90% completion |
| yellow | `#ffd23d` / `#ffb13d` | 50–90% completion / warnings, "held", drafts |
| red | `#ff7a7a` (UI), `#ff6b6b` (heatmap) | Negative delta, <50% completion, destructive |
| text | `#cdd8ea` | Primary text |
| dim | `#6f7e95` | Labels, secondary text |
| faint | `#3a4658` / `#54617a` | Tertiary / disabled |
| amber (circuit) | `#e0913f` | Circuit-board decorative lines |

**Typography** — two families only:
- **Rajdhani** (`--disp`): display/UI numerals and body text. Weights 400/500/600/700.
- **JetBrains Mono** (`--mono`): all labels, meta, tags, monospace readouts. Weights 400/500/700.
- Labels are uppercase with wide letter-spacing (`.12em`–`.28em`). Body copy uses Rajdhani at `line-height:1.5`.
- Scale: hero numerals 70–76px; section titles 22–34px; body 13–15px; labels 9–12px.

**Spacing / shape**
- Module padding: 16–18px. Grid/flex gaps: 14–18px. Page padding: 60–80px.
- **No border radius** on cards/buttons (sharp corners are intentional); small elements use 3px max. Dots/status use `border-radius:50%`.
- Corner accents: 2px L-shaped brackets on key panels (top-left / bottom-right).
- Shadows are **glows**, not drop shadows: `0 0 8–16px <accent at 30–50% alpha>`.

**Motion**
- Progress dial + bar: cubic ease-out, ~650 ms, on every value change (never snaps).
- Points counter: cubic ease-out, ~500 ms count-up.
- First-mount dial: 0 → value over ~1,300 ms.
- Ambient: scanline sweep (7s), blink (1.4–1.6s) on syncing/at-risk dots, dashed-line data sweep (3s) on the mini graph.

---

## Screens / Views

The app is one console with a persistent top bar (logo, connection dots, rank chip, streak) and a tab strip. Six tabs swap the body.

### Top bar (all tabs)
- Left: shield glyph + "OPERATIVE CONSOLE" title.
- Right: 3 connection status dots (G-CAL / MFP / CANVAS — green=connected, amber+blink=syncing, grey=off), a rank chip (`<RANK> · R<n>` + points + `🔥<streak>d`).
- Tab strip below: HOME / WRITE / TRACK / HEALTH / AI / ACCOUNT. Active tab = cyan text + 2px cyan bottom border + faint cyan bg.

### 1. HOME
**Purpose:** the glanceable "am I winning today?" view.
**Layout:** rank banner (full width) → date strip → horizontal Day's Progress bar → 3-column grid `360px / 1fr / 400px`.
- **Rank banner:** rank shield (rank number) + name + tier, big lifetime points with a tier-progress bar, "RANK PTS TODAY" delta (green ▲ / red ▼, glitch animation when negative), streak count, and a "DETAILS ↗" button → Account.
- **Date strip:** huge day number + month button (opens the calendar dropdown, see Interactions) + weekday/day-of-year, an animated sparkline, and a sys-time/coords readout.
- **Left column:** *Daily Habits* module (checklist, each row shows +20, a GATE OPEN/CLOSED chip, and a hint of how many habits remain to open the gate) and *Today's Tasks* module (checklist with per-task point share, tag, delete button, "+ ADD TASK", pool = 60).
- **Center column:** *Day's Progress* radial dial (conic-gradient ring, big % in center, habits/tasks fractions beside it) and the *Today's Score* ledger (see below).
- **Right column:** *Schedule* — a time-gridded day timeline (6 AM–midnight) with add-event row (start/end time inputs + title + ADD) and draggable-looking event blocks colored by tag, each with a done toggle, inline-editable title, and delete.
- **Today's Score ledger:** live breakdown — Habits (+pts), Daily deficit (−100), Task pool (locked until gate opens), All-tasks bonus, Held points callout (when gate closed), NET SCORE, × streak multiplier, and the final "RANK POINTS TODAY" change. For non-today dates it shows a "scoring runs on the current day only" note + "JUMP TO TODAY" button.

> **Removed from HOME (per latest revision):** the old "Rank Track" mini-graph card and the "Assistant · Online" shortcut button. Do not reintroduce them.

### 2. WRITE (daily journal)
**Purpose:** one-tap daily journaling with per-day history.
**Layout:** header (title + calendar dropdown + today/past/future badge) → 2-column `1.5fr / 1fr`.
- **New Entry (left):** a prompt banner, an **entry title input**, a body textarea, a row of mood chips (Focused/Calm/Tired/Proud/Curious), a live word count, and a **SEND ▸** button that commits the entry to the selected day (timestamped).
- **Entries · <day> (left, below editor):** all entries for the selected day, newest first (time, title, mood tag, text) — empty state when none.
- **Journal History (right):** recent entries across all days; clicking one navigates the selected date to that day.

### 3. TRACK (progress over time)
**Purpose:** consistency and trends.
**Layout:** 4 stat cards → **30-day completion heatmap** → 2 trend charts → habit-consistency bars.
- **Completion heatmap (key feature):** a calendar grid, one cell per day for the last 30 days, laid out Sun–Sat with leading blanks. Cell color by that day's completion %: **>90% green**, **50–90% yellow**, **<50% red**. Each cell shows the date number + %. Today's cell is outlined in cyan. A legend sits in the header.
- Below: Completion % area chart, Rank Points Earned area chart (30 days), and per-habit consistency bars with 🔥 streak counts.

### 4. HEALTH (via MyFitnessPal)
**Purpose:** daily health stats, browsable by date.
**Layout:** header (title + **calendar dropdown** + today/history/future badge) → 4 metric cards (Calories, Protein, Steps, Sleep score vs. targets) → weekly steps bar chart + macros panel.
- Selecting a **past** date shows that day's historical stats; **today** shows live values; a **future** date shows an empty "no health data" state.

### 5. AI (assistant)
**Purpose:** conversational assistant. Chat transcript + input, quick-action buttons (Plan my day / Summarize this week / Appraise a goal / Where am I slipping?), and a capabilities panel. (Prototype transcript is static demo content.)

### 6. ACCOUNT
**Purpose:** profile, scoring reference, rank ladder, and habit + integration management.
**Layout:** profile hero (rank shield, name, tier, lifetime points + progress, streak/best) → **Linked apps** button → 3-column grid.
- **Linked apps (small box):** shows connected count + source names; **click opens the "LINK A SOURCE" popout modal** (see Interactions) to connect/disconnect Google Calendar, MyFitnessPal, Canvas, Google Health, Apple Health, Notion. This replaced the old "connected sources" panel.
- **Scoring Model card:** the per-day point math (Habits +100, deficit −100, task pool +60, bonus +25, max net +85, streak ×, held points, goal appraisal range).
- **Rank Ladder card:** **all 8 ranks**, Rank 1 (Him) at top → Rank 8 (Subhuman) at bottom, current rank highlighted + "YOU" badge.
- **Daily Habits manager:** add / rename / remove habits, **hard cap of 5** (shows "CAP REACHED" at 5, hides the add row), plus an "OPEN ON HOME ↗" button that jumps to the HOME habits.

---

## Interactions & Behavior

- **Tab switching:** click a tab in the strip; body swaps instantly. Several in-body buttons deep-link to tabs (e.g. banner "DETAILS ↗" → Account, habit manager "OPEN ON HOME ↗" → Home).
- **Calendar dropdown** (HOME date button, WRITE & HEALTH headers): opens a month grid; navigate months/years with ‹ › « »; click a day to set the selected date app-wide; today is outlined in violet, selected is filled cyan. Closes on outside click. The selected date drives which journal entries and which health stats show.
- **Habit / task toggle:** click a row to mark done/undone → recomputes score + animates the progress dial and points counter. Only interactive for **today**; past/future rows render locked.
- **Add / remove / rename:** tasks are unlimited; **habits capped at 5** (enforced in `itemAdd`/`addHabit`). New-habit input commits on Enter or "+ ADD".
- **Schedule:** add an event with start/end time + title (rejects end ≤ start); toggle done, edit title inline, delete.
- **Journal SEND:** requires non-empty body; stamps current time, uses entry title (or "Untitled entry") + selected mood, appends to the selected day.
- **Link a source popout:** modal over the console with a dark scrim; each source row has CONNECT / DISCONNECT toggling its status (updates the top-bar dots and Health connection state). Closes on scrim click or ✕.
- **Progress animation:** the dial + bar ease to new values (never snap) — see Design Tokens › Motion.

## State Management
Core state the app needs (from the prototype's `Component` class):
- `activeTab` — current tab.
- `habits[]` `{name, done}` (max 5), `tasks[]` `{name, tag, done}`.
- `schedule[]` `{start, end, title, tag, done}` (minutes-from-midnight), plus draft `fStart/fEnd/fTitle`.
- `selY/selM/selD` (selected date), `calY/calM/calOpen` (calendar dropdown), and a fixed "today" (`2026-06-30` in the prototype — replace with real `now`).
- `journal` — map of `YYYY-MM-DD → [{time, title, mood, text}]`; draft `wTitle/wText/wMood`.
- `sources[]` `{name, key, connected, syncing}`; `linkOpen` (modal); `newHabit` (draft).
- Ranked system: `startPoints` (seed lifetime total, prop, default 3315), `posStreakPrev`, `negStreakPrev`, `bestStreak`; animated display values `dial`, `dispPts`.
- **Derived (never stored):** the whole score/rank breakdown is computed each render from habits/tasks via `score()` + `rankInfo()` + `mult()`. Do not persist derived values.

**Production data requirements (prototype fakes these):** persist a per-day record (habits/tasks completion, net score, streak state, Held-Points bucket) so streaks and §8 Held Points carry across days; the completion heatmap, historical Health stats, and trend charts should read real history instead of the deterministic demo generators.

## The Ranked Points System
This is the product's core mechanic. **The full, authoritative spec is `spec/points-ranking-system.md`** (updated to v0.3 with the final rank names and an "As-built implementation notes" section, §10, mapping every rule to the prototype's methods). Summary:
- Each day starts at **−100**; 5 habits × 20 = up to +100 (breakeven). All 5 habits open the **Gate**.
- Tasks draw from a **60-pt pool** (split evenly across planned tasks) + **25** all-done bonus — but only count when the Gate is open; otherwise they go to a **Held Points** bucket (1-day grace at 50%).
- Daily net (max +85) is scaled by a **streak multiplier** (up to ×2.5) and added to lifetime **Rank Points**, which map onto the **8-rank ladder**.
- Ranks (low→high): **Subhuman, Chud, Chadling, Truly Inspired, High Tier Human, Divine Intervention, Low Tier God, Him**, each with tiers III→II→I.

## Assets
- **Fonts:** Rajdhani + JetBrains Mono via Google Fonts (already linked in the prototype `<helmet>`). Use your codebase's font-loading approach.
- **No image assets** — all iconography is CSS/SVG (shield clip-paths, circuit-board SVG patterns, chart polylines, glyph characters like ◇ ✎ ◈ ✚ ✦ ⬡). Recreate with your icon system or inline SVG.
- The uploaded `IMG_7831.HEIC` in the source folder was not used in the design.

## Files
- `Daily Dashboard.dc.html` — the complete prototype (template + logic). Open in a browser to interact. **Primary reference.**
- `support.js` — the runtime the prototype needs to run locally (not for production).
- `screenshots/` — full-console reference captures of all six tabs.
- `spec/points-ranking-system.md` — **authoritative ranked-system spec (v0.3)**, incl. as-built notes §10.
- `spec/PRD.md` — full product requirements document.
- `spec/product-README.md` — product overview / vision.
