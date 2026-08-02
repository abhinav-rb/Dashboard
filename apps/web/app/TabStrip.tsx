"use client";

import Link from "next/link";
import { color } from "@dashboard/ui";
import { useNavProgress } from "./NavProgress";

const TABS: [key: string, label: string, href: string][] = [
  ["home", "HOME", "/"],
  ["write", "WRITE", "/write"],
  ["track", "TRACK", "/track"],
  ["health", "HEALTH", "/health"],
  ["ai", "AI", "/ai"],
  ["account", "ACCOUNT", "/account"],
];

export function TabStrip({ active }: { active: string }) {
  const { start } = useNavProgress();
  return (
    <nav
      style={{
        position: "relative",
        zIndex: 2,
        display: "flex",
        gap: 2,
        flexWrap: "wrap",
        borderBottom: `1px solid ${color.line}`,
        margin: "8px 0 16px",
      }}
    >
      {TABS.map(([key, label, href]) => {
        const on = key === active;
        return (
          <Link
            key={key}
            href={href}
            // Fire the top loading bar on a plain left-click to another tab.
            // Skip modifier/middle clicks (open-in-new) so the bar can't stick.
            onClick={(e) => {
              if (on || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              start();
            }}
            style={{
              display: "inline-flex",
              alignItems: "center",
              minHeight: 44, // comfortable touch target (main mobile nav)
              padding: "10px 16px",
              font: "700 11px/1 var(--font-mono)",
              letterSpacing: ".18em",
              textDecoration: "none",
              color: on ? color.cy : color.dim,
              borderBottom: on ? `2px solid ${color.cy}` : "2px solid transparent",
              background: on ? "rgba(95,208,255,.06)" : "transparent",
            }}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
