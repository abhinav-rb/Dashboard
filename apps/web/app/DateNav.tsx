"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { color } from "@dashboard/ui";
import { Calendar } from "./Calendar";

const mono = "var(--font-mono)";

/** Date button + calendar dropdown that navigates `basePath?date=` (WRITE/HEALTH). */
export function DateNav({ basePath, date, today }: { basePath: string; date: string; today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const pick = (key: string) => {
    setOpen(false);
    router.push(key === today ? basePath : `${basePath}?date=${key}`);
  };
  const badge = date === today ? ["TODAY", color.grn] : date > today ? ["FUTURE", color.faint] : ["HISTORY", color.amber];

  return (
    <div style={{ position: "relative", zIndex: open ? 50 : undefined, display: "inline-flex", alignItems: "center", gap: 8 }}>
      <button
        onClick={() => setOpen((o) => !o)}
        style={{ display: "flex", alignItems: "center", gap: 8, background: "rgba(95,208,255,.06)", border: `1px solid ${color.line}`, padding: "7px 11px", cursor: "pointer", font: `700 12px/1 ${mono}`, letterSpacing: ".12em", color: color.cy }}
      >
        <span>▦ {date}</span>
        <span style={{ font: `700 8px/1 ${mono}`, color: color.dim }}>▼</span>
      </button>
      <span style={{ font: `600 9px/1 ${mono}`, letterSpacing: ".14em", color: badge[1], border: `1px solid ${badge[1]}55`, padding: "4px 7px" }}>{badge[0]}</span>
      {open && <Calendar selected={date} today={today} onPick={pick} onClose={() => setOpen(false)} />}
    </div>
  );
}
