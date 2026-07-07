/**
 * Design tokens — the single source of truth for the "tactical / HUD console"
 * theme, transcribed from the design handoff (design_handoff_daily_dashboard/
 * README.md › Design Tokens). Mirrored into CSS variables in the web app's
 * globals.css so both TS and CSS reference the same palette.
 */

export const color = {
  bg: "#04050a", // app background
  console: "#06070c", // console panel base
  panel: "#0b0f19", // card / module surfaces
  line: "rgba(95,175,255,.18)", // hairline borders
  cy: "#5fd0ff", // primary accent, points
  vi: "#b48cff", // secondary accent, tasks, rank
  mag: "#ff66e0", // streak, selected
  grn: "#3df0a0", // positive / gate open / >90%
  yellow: "#ffd23d", // 50-90% completion
  amber: "#ffb13d", // warnings / held / drafts
  red: "#ff7a7a", // negative / <50% / destructive
  heatRed: "#ff6b6b", // heatmap <50%
  text: "#cdd8ea", // primary text
  dim: "#6f7e95", // labels / secondary
  faint: "#54617a", // tertiary / disabled
  circuit: "#e0913f", // circuit-board decorative
} as const;

export const font = {
  display: "'Rajdhani', sans-serif", // display / UI numerals / body
  mono: "'JetBrains Mono', ui-monospace, monospace", // labels / meta / readouts
} as const;

/** Completion-percentage → heatmap color (spec: >90 green, 50-90 yellow, <50 red). */
export function completionColor(pct: number): string {
  if (pct > 90) return color.grn;
  if (pct >= 50) return color.yellow;
  return color.heatRed;
}

export const tokens = { color, font } as const;
export type Tokens = typeof tokens;
