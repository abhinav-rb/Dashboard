# Product Requirements Document — Daily Dashboard

> Working title: **Daily Dashboard** — "Home Base" (a "glorified notes app")
> Status: Draft v0.2
> Last updated: June 30, 2026
> Author: [Your name]

---

## 1. Overview

Daily Dashboard is a personal productivity app built around a single, glanceable **home base** screen that shows everything that matters for *today*: habits, tasks, schedule, health metrics, and a journaling prompt — unified by a visual "Day's Progress" meter.

The core idea is that existing notes apps scatter this information across separate lists, files, and tools. This product pulls it into one dashboard so the user can see, in a few seconds, how their day is going and what's left to do.

Beyond the daily view, the product layers in four things that make it more than a tracker:

- A **ranked / points system** that rewards consistency and turns daily progress into a sense of advancement.
- **Connections to the apps the user already uses** (e.g., Canvas, MyFitnessPal, Google Calendar) so data flows in instead of being re-entered.
- A **progress-over-time graph** so the user can see trends and consistency, not just today.
- A connected **AI assistant (LLM)** that helps plan the day against the calendar, summarizes progress and consistency over time, and awards points when goals are met.

This document describes the first release as a **desktop application**, with **iOS** planned as a follow-on phase that reuses the same data model and core logic.

## 2. Problem Statement

Tracking daily progress today means jumping between a habit tracker, a to-do list, a calendar, a health app, and a journal. The information lives in different places, so there's no single answer to "how is my day going?"

Users who want to build consistent routines lose momentum because:

- There's no one place that shows the full picture of a day.
- Habits, tasks, and goals are tracked separately and feel disconnected.
- Progress isn't visible at a glance, so it's hard to feel — or stay — motivated.

## 3. Goals & Non-Goals

### Goals

- Provide a **single dashboard** ("home base") that surfaces the day's habits, tasks, schedule, health metrics, and journaling in one view.
- Make daily progress **visually obvious** through a progress meter.
- Reward consistency with a **ranked / points system** that gives the user a sense of advancement over time.
- **Connect to the user's existing apps** (Canvas, MyFitnessPal, Google Calendar, etc.) so progress flows in automatically rather than being manually re-entered.
- Connect the schedule and tasks to **longer-term goals** so daily actions feel purposeful.
- Lower the friction of journaling with a **daily prompt** and a place to reflect on the day's progress.
- **Track progress over time** with a graph that shows trends and consistency.
- Provide an **AI assistant** that can plan the day with the calendar, summarize progress over time, and appraise goals for points.
- Ship a usable **desktop** experience first; design the foundation so **iOS** can follow.

### Non-Goals (for v1)

- Team or multi-user collaboration.
- Deep project management (dependencies, Gantt charts, etc.).
- A full-featured calendar replacement — the schedule is lightweight and day-focused, even when it pulls from Google Calendar.
- Social or sharing features.
- Cross-device sync between desktop and iOS (Phase 2+ consideration).

## 4. Target User

The primary user is an individual who wants to build and maintain daily routines and reflect on their progress — someone currently juggling several apps to do it. They value simplicity, a clear visual sense of momentum, and a private space for journaling.

## 5. Platform Strategy

| Phase | Platform | Notes |
|-------|----------|-------|
| **Phase 1 (this PRD)** | Desktop application | Primary build. Single-user, local-first data. |
| **Phase 2** | iOS | Adapts the same dashboard and data model to a mobile form factor. |

The desktop build should keep platform-specific code separated from the core data model and business logic so the iOS adaptation can reuse as much as possible. Data sync between desktop and iOS is out of scope for Phase 1 but should not be designed *against* — i.e., avoid choices that would make future sync impossible.

## 6. Core Features

### 6.1 Daily Dashboard (the home screen)

The central screen. Shows the current **date** as a header and organizes the day into clear regions (see Section 7 for layout). It is the first thing the user sees on open.

### 6.2 Daily Habits

A checklist of recurring daily habits the user can check off. Examples from the concept: *write once a day, draw once a day, learn something new.*

- Each habit is a simple toggle (done / not done) for the day.
- Users can add, edit, reorder, and remove habits.
- Completed habits contribute to the Day's Progress meter.
- Habits reset each day; historical completion is retained for streaks/trends (trends UI can be a later iteration).

### 6.3 Today's Tasks

A list of one-off tasks for the current day, separate from recurring habits.

- Add, complete, edit, and remove tasks.
- Completed tasks contribute to the Day's Progress meter.

### 6.4 Tentative Schedule (connected to goals)

A lightweight, day-focused schedule of planned blocks or items.

- Schedule items can be **linked to a goal**, so the user can see how today's plan ladders up to something longer-term.
- "Tentative" framing: this is a flexible plan for the day, not a rigid calendar.
- Goals are a supporting concept here: a goal is something a user is working toward, to which schedule items (and potentially tasks) can be attached.

### 6.5 Health Metrics

A panel of daily health figures the user tracks against goals:

- **Calorie goal** (target vs. actual)
- **Protein goal** (target vs. actual)
- **Step count**
- **Sleep score**

For v1, entry can be manual/simple. Each metric shows progress toward its target. These contribute to the day's overall sense of progress.

### 6.6 Journal Entry (with prompt)

A "Write" area for a **daily journal entry**, opened with a **prompt** to reduce the blank-page problem.

- One entry per day, editable throughout the day.
- A prompt is surfaced to give the user a starting point.
- Entries are saved and retrievable by date.

### 6.7 Day's Progress Meter

A prominent **visual meter** (sketched as a radial/circular dial) that summarizes how complete the day is.

- Aggregates progress across the day's components — at minimum habits and tasks; ideally also health goals.
- The exact weighting/formula is to be defined (see Open Questions), but the meter should feel responsive: checking things off visibly moves it.
- This is the emotional centerpiece — the "am I winning today?" indicator.

### 6.8 Ranked / Points System

A gamified layer that rewards consistency and progress, giving the user a sense of advancement beyond a single day.

- The user **earns points** for completing habits, tasks, and goals.
- Goals can be **appraised for points** — when a goal is met, it's evaluated and awarded a point value (the AI assistant can assist with this; see 6.11).
- Accumulated points feed into a **rank** the user progresses through over time.
- Ranking should reward *consistency*, not just one-off bursts — sustained daily engagement matters.
- Exact point values, rank tiers, and the rules for appraising goals are to be defined (see Open Questions).

### 6.9 App Integrations

The dashboard connects to apps the user already relies on, so data flows in instead of being manually re-entered. Named targets:

- **Google Calendar** — pulls the day's events to inform the schedule and AI day-planning.
- **MyFitnessPal** — feeds health metrics (e.g., calories, protein).
- **Canvas** — pulls in assignments/tasks/deadlines.
- *...and others over time (the integration list is expected to grow).*

Design considerations:

- Integrations require secure handling of third-party **credentials/tokens** (e.g., OAuth). The user authorizes each connection; the app stores tokens securely and never exposes them.
- Each integration should be **optional** — the app is fully usable with none connected, and degrades gracefully when a service is unavailable.
- Integrations should be structured as **pluggable connectors** so new services can be added without reworking the core.
- *Open item:* confirm which "Canvas" is intended (e.g., the Canvas LMS) and which others are in scope for v1 vs. later.

### 6.10 Progress Over Time (Graph)

A view that visualizes the user's progress and consistency across days/weeks, not just the current day.

- A **graph** charts progress over time (e.g., daily completion, points earned, streaks).
- Helps the user see trends and stay motivated by their trajectory.
- Pairs with the AI assistant's ability to summarize consistency over time (see 6.11).

### 6.11 AI Assistant (Connected LLM)

An LLM connected to the app that acts as a planning and reflection partner. Core capabilities for v1:

1. **Plan the day** — works with **Google Calendar** to help the user lay out their day around existing events, habits, and tasks.
2. **Summarize progress & consistency over time** — reviews the user's history and produces plain-language summaries of how they're doing and how consistent they've been.
3. **Appraise goals for points** — when the user completes a goal, the assistant evaluates it and awards an appropriate point value into the ranked system (6.8).

Design considerations:

- The assistant operates on the user's own data; **privacy and what data is shared with the model** must be clearly defined and, ideally, user-controllable.
- The assistant's point appraisals should be **consistent and explainable** so the ranking feels fair.
- The choice of model/provider and how it's invoked (local vs. API) is an open question (see below).

## 7. Layout & Information Architecture

The dashboard is a single screen. Based on the concept sketch, the layout groups content into columns with the progress meter as a focal element:

```
+--------------------------------------------------------------+
|  DATE                                                        |
+----------------+------------------+-----------+--------------+
|  DAILY HABITS  |     HEALTH       |   WRITE   |              |
|                |                  |           |   DAY'S      |
|  [ ] habit 1   |  Calorie goal    |  Daily    |  PROGRESS    |
|  [ ] habit 2   |  Protein goal    |  Journal  |   METER      |
|  [ ] habit 3   |  Step count      |  Entry    |  (radial)    |
|  [ ] habit 4   |  Sleep score     |  + prompt |              |
|  ...           |                  |           |              |
+----------------+------------------+-----------+--------------+
```

Notes for design (Claude Design handoff):

- The **date** anchors the top of the screen.
- **Daily Habits** read as a vertical checklist.
- **Health** is a set of small metric widgets, each showing progress toward a goal.
- **Write / Journal** is a text area introduced by a prompt.
- The **Day's Progress meter** is large and visually dominant — it's the signature element.
- **Today's Tasks** and the **Tentative Schedule** also need a home on (or accessible from) this screen; placement is open for the design phase.
- The **rank / points** status, the **progress-over-time graph**, and an entry point to the **AI assistant** also need placement — they may live on the home base or on adjacent screens reachable from it.

This is a layout *intent*, not a final visual design. The next step is a UI draft via Claude Design.

## 8. User Stories

- As a user, I want to open the app and immediately see my day, so I don't have to check five different apps.
- As a user, I want to check off daily habits and watch a progress meter move, so I feel momentum.
- As a user, I want my schedule items tied to goals, so my day feels connected to what I'm working toward.
- As a user, I want a daily journaling prompt, so I actually write something instead of staring at a blank page.
- As a user, I want to track health goals (calories, protein, steps, sleep) alongside everything else, so my wellbeing is part of my daily picture.
- As a user, I want my entries and completions saved by date, so I can look back over time.

## 9. Data Model (high level)

A first sketch of the core entities, to keep the desktop build portable to iOS:

- **Day** — a dated container; aggregates the day's state and progress.
- **Habit** — recurring; has a daily completion record per Day.
- **Task** — one-off; belongs to a Day; has a completion state.
- **ScheduleItem** — a planned block for a Day; may link to a **Goal**; may originate from a connected calendar.
- **Goal** — a longer-term objective that ScheduleItems (and optionally Tasks) connect to; can be appraised for a **point value** when met.
- **HealthMetric** — a value + target for a Day (calorie, protein, steps, sleep); may be populated from an integration.
- **JournalEntry** — one per Day; includes the prompt used and the user's text.
- **PointsLedger / Rank** — record of points earned (per habit, task, goal) and the user's current rank/tier derived from them.
- **Integration / ConnectedSource** — a connected third-party app (e.g., Google Calendar, MyFitnessPal, Canvas), including its auth state and the data it supplies.
- **AssistantInteraction** *(optional)* — a record of AI assistant actions (plans generated, summaries, point appraisals) for transparency and history.

Data should be **local-first** for the user's own content in v1. Third-party **credentials/tokens** for integrations must be stored securely. The schema should be defined so that adding cross-device sync later is feasible.

## 10. Success Metrics

- **Daily active use** — the user opens the dashboard most days.
- **Habit completion rate** — trends upward over a user's first weeks.
- **Journaling consistency** — share of days with a journal entry.
- **Points / rank progression** — the user steadily climbs ranks, indicating sustained engagement.
- **Integration adoption** — share of users who connect at least one external app.
- **AI assistant usage** — the user regularly uses day-planning and progress summaries.
- **Retention** — the user keeps returning over weeks, not just days.
- Qualitatively: the user reports the dashboard gives them a clear, motivating picture of their day and their progress over time.

## 11. Open Questions

- **Progress meter formula:** What exactly counts toward the meter, and how is it weighted (habits vs. tasks vs. health goals)? Is it a simple percentage or weighted?
- **Ranked system rules:** What are the point values, rank tiers, and the rules for how the AI appraises a goal for points? How is consistency rewarded vs. raw volume?
- **Integrations scope:** Which "Canvas" is intended (e.g., Canvas LMS)? Which integrations ship in v1 vs. later? What's the auth approach (OAuth) and how are tokens stored?
- **AI assistant model:** Which model/provider, invoked locally or via API? What user data is shared with it, and how is that controlled and disclosed?
- **Tasks & schedule placement:** Where do Today's Tasks and the Tentative Schedule live in the layout relative to the four sketched columns?
- **Progress graph detail:** What does the over-time graph chart by default (completion %, points, streaks), and over what windows?
- **Health data entry:** When an integration like MyFitnessPal is connected, is manual entry still supported as a fallback?
- **Journal prompts:** Where do prompts come from — a curated rotating set, user-defined, or generated by the assistant?
- **Goals depth:** How rich is the Goal concept in v1 — just a label to attach to schedule items, or something with its own progress view and point appraisal?
- **Desktop tech stack:** Which framework for the desktop build, chosen with the eventual iOS path *and* the need for network/integrations in mind?

## 12. Out of Scope for v1

- Cross-device sync.
- Multi-user / sharing.
- Advanced analytics and reporting beyond the progress-over-time graph.
- Reminders / notifications system (candidate for a fast-follow).
- An open-ended marketplace of integrations — v1 targets a defined initial set (e.g., Google Calendar, MyFitnessPal, Canvas).

---

*Next step: produce a UI draft for the dashboard via Claude Design, using Section 7 as the layout starting point.*
