"use client";

import { useEffect, useRef, useState } from "react";
import { color } from "@dashboard/ui";

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const mono = "var(--font-mono)";
const disp = "var(--font-display)";

/** Month-grid date picker. `selected`/`today` are YYYY-MM-DD; onPick fires a key. */
export function Calendar({
  selected,
  today,
  onPick,
  onClose,
}: {
  selected: string;
  today: string;
  onPick: (key: string) => void;
  onClose: () => void;
}) {
  const [sy, sm] = selected.split("-").map(Number);
  const [calY, setCalY] = useState(sy!);
  const [calM, setCalM] = useState(sm! - 1);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [onClose]);

  const shift = (delta: number) => {
    let m = calM + delta,
      y = calY;
    while (m < 0) {
      m += 12;
      y -= 1;
    }
    while (m > 11) {
      m -= 12;
      y += 1;
    }
    setCalM(m);
    setCalY(y);
  };

  const firstDow = new Date(calY, calM, 1).getDay();
  const daysIn = new Date(calY, calM + 1, 0).getDate();
  const key = (d: number) => `${calY}-${String(calM + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (let d = 1; d <= daysIn; d++) cells.push(d);

  const navBtn: React.CSSProperties = {
    background: "rgba(95,208,255,.06)",
    border: `1px solid ${color.line}`,
    color: color.cy,
    font: `700 12px/1 ${mono}`,
    padding: "4px 8px",
    cursor: "pointer",
  };

  return (
    <div
      ref={ref}
      style={{
        position: "absolute",
        top: "calc(100% + 10px)",
        left: 0,
        zIndex: 60,
        width: 296,
        padding: 16,
        background: "#0a0e18",
        border: "1px solid rgba(95,208,255,.4)",
        boxShadow: "0 20px 54px rgba(0,0,0,.65), 0 0 26px rgba(95,208,255,.12)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14, gap: 6 }}>
        <div style={{ display: "flex", gap: 5 }}>
          <button onClick={() => shift(-12)} style={navBtn} aria-label="Previous year">«</button>
          <button onClick={() => shift(-1)} style={navBtn} aria-label="Previous month">‹</button>
        </div>
        <span style={{ flex: 1, textAlign: "center", font: `700 14px/1 ${disp}`, letterSpacing: ".14em", color: color.text }}>
          {MONTHS[calM]} {calY}
        </span>
        <div style={{ display: "flex", gap: 5 }}>
          <button onClick={() => shift(1)} style={navBtn} aria-label="Next month">›</button>
          <button onClick={() => shift(12)} style={navBtn} aria-label="Next year">»</button>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 5, marginBottom: 7 }}>
        {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
          <span key={i} style={{ textAlign: "center", font: `600 9px/1 ${mono}`, color: "#3a4658" }}>{d}</span>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 5 }}>
        {cells.map((d, i) => {
          if (d === null) return <span key={i} />;
          const k = key(d);
          const isSel = k === selected;
          const isToday = k === today;
          return (
            <button
              key={i}
              onClick={() => onPick(k)}
              style={{
                aspectRatio: "1",
                font: `600 12px/1 ${mono}`,
                cursor: "pointer",
                color: isSel ? "#04050a" : color.text,
                background: isSel ? color.cy : "transparent",
                border: `1px solid ${isToday && !isSel ? color.vi : "transparent"}`,
              }}
            >
              {d}
            </button>
          );
        })}
      </div>
    </div>
  );
}
