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
        gap: 8,
        flexWrap: "wrap",
        paddingBottom: 14,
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
            // Neon-purple outlined chips so the tabs read clearly; the active tab
            // is lit (solid border + glow + fill), the rest sit at a calm outline
            // and brighten on hover.
            onMouseEnter={(e) => {
              if (on) return;
              e.currentTarget.style.borderColor = color.vi;
              e.currentTarget.style.boxShadow = "0 0 12px rgba(180,140,255,.5)";
              e.currentTarget.style.color = color.text;
            }}
            onMouseLeave={(e) => {
              if (on) return;
              e.currentTarget.style.borderColor = "rgba(180,140,255,.55)";
              e.currentTarget.style.boxShadow = "0 0 6px rgba(180,140,255,.16)";
              e.currentTarget.style.color = color.dim;
            }}
            style={{
              display: "inline-flex",
              alignItems: "center",
              minHeight: 44, // comfortable touch target (main mobile nav)
              padding: "9px 18px",
              font: "700 11px/1 var(--font-mono)",
              letterSpacing: ".18em",
              textDecoration: "none",
              borderRadius: 3,
              color: on ? "#fff" : color.dim,
              border: `1px solid ${on ? color.vi : "rgba(180,140,255,.55)"}`,
              background: on ? "rgba(180,140,255,.16)" : "rgba(180,140,255,.05)",
              boxShadow: on
                ? "0 0 14px rgba(180,140,255,.6), inset 0 0 10px rgba(180,140,255,.16)"
                : "0 0 6px rgba(180,140,255,.16)",
              transition: "border-color 140ms ease, box-shadow 140ms ease, background 140ms ease, color 140ms ease",
            }}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
