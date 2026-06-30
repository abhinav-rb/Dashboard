# Daily Dashboard — "Home Base"

A personal productivity app built around a single, glanceable **home base** screen that shows everything that matters for *today*: habits, tasks, schedule, health metrics, and a journaling prompt — unified by a visual **Day's Progress** meter.

> Status: Draft v0.2 · Last updated: June 30, 2026
>
> 📄 Full product requirements: [PRD.md](PRD.md)

---

## Why

Tracking daily progress today means jumping between a habit tracker, a to-do list, a calendar, a health app, and a journal. The information lives in different places, so there's no single answer to *"how is my day going?"* Daily Dashboard pulls it all into one view so you can see, in a few seconds, how your day is going and what's left to do.

## What it does

- **Daily Dashboard** — one glanceable home screen for the whole day.
- **Daily Habits** — a recurring checklist that feeds the progress meter.
- **Today's Tasks** — one-off tasks for the current day.
- **Tentative Schedule** — a lightweight, day-focused plan, with items linkable to longer-term **goals**.
- **Health Metrics** — calories, protein, steps, and sleep tracked against targets.
- **Journal Entry** — one daily entry, opened with a prompt to beat the blank page.
- **Day's Progress Meter** — the signature radial dial: *"am I winning today?"*
- **Ranked / Points System** — rewards consistency and turns daily progress into advancement.
- **App Integrations** — pluggable connectors for Google Calendar, MyFitnessPal, Canvas, and more.
- **Progress Over Time** — a graph of trends and consistency across days and weeks.
- **AI Assistant (LLM)** — plans the day against your calendar, summarizes progress over time, and appraises goals for points.

## Platform strategy

| Phase | Platform | Notes |
|-------|----------|-------|
| **Phase 1** | Desktop | Primary build. Single-user, local-first data. |
| **Phase 2** | iOS | Reuses the same dashboard and data model. |

Platform-specific code is kept separate from the core data model and business logic so the iOS adaptation can reuse as much as possible. Cross-device sync is out of scope for Phase 1 but the schema is designed not to preclude it.

## Status

Early draft. The next step is a UI draft for the dashboard, using Section 7 of the [PRD](PRD.md) as the layout starting point. See the PRD's [Open Questions](PRD.md#11-open-questions) for the decisions still to be made (progress formula, ranked-system rules, integration scope, AI model choice, and tech stack).
