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

## Tech stack

Next.js (App Router) + React + TypeScript + Tailwind v4 on **Vercel**, backed by
**Supabase** (Postgres + RLS + Auth). npm-workspaces monorepo: `apps/web` +
`packages/{engine,config,types,ui}`. Desktop packaging (Tauri) and iOS come later.

## Status

**Working prototype (P0–P8).** Live on a cloud Supabase backend: multi-user auth
(email + Google) with RLS, the six-tab console (**HOME** with habits/tasks/schedule/
calendar + live engine scoring · **WRITE** journal · **TRACK** heatmap · **HEALTH**
manual metrics · **AI** BYOK assistant · **ACCOUNT** rank ladder + habit manager),
the server-authoritative **Action Layer**, the nightly **rollover** (daily_records +
streaks + held points, live-verified), a **Canvas** integration, and a first
**security pass** (rate limiting, validation, CSP, DB hardening — 67 tests).
**Remaining:** Google/Health OAuth, the Tauri desktop build, and the **P9 security
hardening** + polish pass before beta. See **[PROGRESS.md](PROGRESS.md)** to resume.

## Docs map

- **[PROGRESS.md](PROGRESS.md)** — live build status + how to run/verify (start here)
- **[BUILD_PLAN.md](BUILD_PLAN.md)** — the production plan, phase by phase
- **[SECURITY.md](SECURITY.md)** — security rules for the team, audit results, pre-launch checklist
- **[PRD.md](PRD.md)** / **[points-ranking-system.md](points-ranking-system.md)** — product + the ranked-points spec

## Security

Security is being built in from the start (RLS, server-authoritative scoring,
encrypted secrets, rate limiting, CSP). **Anyone contributing must read
[SECURITY.md](SECURITY.md).** A full external audit + pen-test is required before
public launch.
