export { color, font, tokens, completionColor, type Tokens } from "./tokens";

/** Six-tab navigation model for the console (spec: HOME/WRITE/TRACK/HEALTH/AI/ACCOUNT). */
export const TABS = [
  { key: "home", label: "HOME", icon: "◇" },
  { key: "write", label: "WRITE", icon: "✎" },
  { key: "track", label: "TRACK", icon: "◈" },
  { key: "health", label: "HEALTH", icon: "✚" },
  { key: "ai", label: "AI", icon: "✦" },
  { key: "account", label: "ACCOUNT", icon: "⬡" },
] as const;

export type TabKey = (typeof TABS)[number]["key"];
