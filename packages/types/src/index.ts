/**
 * Shared domain types for the Daily Dashboard.
 *
 * These mirror the shapes used by the design-reference prototype's `Component`
 * state so the ported engine stays 1:1 with the spec, while being framework- and
 * DB-agnostic (reused by web, desktop, and a future iOS client).
 */

export interface Habit {
  id?: string;
  name: string;
  done: boolean;
  position?: number;
}

export type TaskTag = string;

export interface Task {
  id?: string;
  name: string;
  tag: TaskTag;
  done: boolean;
  goalId?: string;
}

export interface ScheduleItem {
  id?: string;
  /** Minutes from midnight. */
  start: number;
  /** Minutes from midnight. */
  end: number;
  title: string;
  tag: string;
  done: boolean;
  goalId?: string;
}

export type Mood = "FOCUSED" | "CALM" | "TIRED" | "PROUD" | "CURIOUS";

export interface JournalEntry {
  time: string;
  title: string;
  mood: Mood;
  text: string;
}

export interface HealthMetrics {
  calories: number;
  protein: number;
  steps: number;
  sleep: number;
  carbs: number;
  fat: number;
  fiber: number;
}

/** Prior streak state carried into a day's scoring (spec §5). */
export interface StreakState {
  posStreakPrev: number;
  negStreakPrev: number;
  bestStreak: number;
}

/** Result of the daily scoring engine (spec §10.2). */
export interface ScoreResult {
  hPlanned: number;
  hDone: number;
  hPts: number;
  gate: boolean;
  tPlanned: number;
  tDone: number;
  perTask: number;
  taskEarned: number;
  allTasks: boolean;
  bonus: number;
  /** Points that would go to the Held bucket when the gate is closed (spec §8). */
  held: number;
  net: number;
  positive: boolean;
  streakLen: number;
  m: number;
  change: number;
}

/** Result of the rank lookup (spec §10.1). */
export interface RankInfo {
  r: number;
  name: string;
  tier: "I" | "II" | "III";
  pct: number;
  toNext: number;
  nextLabel: string;
  start: number;
  end: number;
}

/** Held-points bucket persisted per user across days (spec §8). */
export interface HeldPoints {
  amount: number;
  originDate: string;
  status: "active" | "expired";
}

/** Connectable external data sources (MyFitnessPal intentionally excluded). */
export type SourceKey =
  | "google-calendar"
  | "canvas"
  | "google-health"
  | "apple-health"
  | "notion";

export interface ConnectedSource {
  key: SourceKey;
  name: string;
  connected: boolean;
  syncing: boolean;
  lastSync?: string;
}

/** BYOK AI provider options (see BUILD_PLAN.md §7.4). */
export type AiProvider = "anthropic" | "openai" | "gemini" | "openai-compatible";

export interface AiCredentialStatus {
  provider: AiProvider;
  model: string;
  baseUrl?: string;
  status: "connected" | "unverified" | "error";
  lastVerifiedAt?: string;
}
