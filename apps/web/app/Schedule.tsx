"use client";

import { useState, useTransition } from "react";
import { color } from "@dashboard/ui";
import {
  addScheduleItem,
  toggleScheduleItem,
  removeScheduleItem,
} from "@/lib/actions/home";
import type { HomeScheduleItem } from "@/lib/data/home";

const mono = "var(--font-mono)";
const disp = "var(--font-display)";

const SPAN_START = 360; // 6 AM
const SPAN_END = 1440; // midnight
const pct = (min: number) => Math.max(0, Math.min(100, ((min - SPAN_START) / (SPAN_END - SPAN_START)) * 100));
const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};
// 12-hour clock with AM/PM (e.g. 540 → "9:00 AM", 780 → "1:00 PM", 1440 → "12:00 AM").
const fmt = (min: number) => {
  const h24 = Math.floor(min / 60) % 24;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(min % 60).padStart(2, "0")} ${h24 < 12 ? "AM" : "PM"}`;
};
// Compact hour-gridline label (e.g. 6 → "6 AM", 12 → "12 PM", 24 → "12 AM").
const hourLabel = (h: number) => {
  const hh = h % 24;
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12} ${hh < 12 ? "AM" : "PM"}`;
};

const tagColor = (tag: string) => {
  const t = tag.toUpperCase();
  if (t.includes("HEALTH")) return color.grn;
  if (t.includes("SHIP") || t.includes("WORK")) return color.cy;
  if (t.includes("CONSIST")) return color.mag;
  return color.vi;
};

export function Schedule({
  date,
  items,
  editable,
  weekdayLabel,
}: {
  date: string;
  items: HomeScheduleItem[];
  editable: boolean;
  weekdayLabel: string;
}) {
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("10:00");
  const [title, setTitle] = useState("");
  const [, startTransition] = useTransition();

  const add = () => {
    const s = toMin(start);
    const e = toMin(end);
    const t = title.trim();
    if (!t || e <= s) return;
    setTitle("");
    startTransition(() => addScheduleItem({ date, startMin: s, endMin: e, title: t }));
  };

  const hourLabels: number[] = [];
  for (let h = 6; h <= 24; h += 3) hourLabels.push(h);

  return (
    <div
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        height: 560,
        border: `1px solid ${color.line}`,
        background: color.panel,
        padding: 16,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
        <span style={{ width: 6, height: 6, background: color.cy, boxShadow: `0 0 8px ${color.cy}` }} />
        <span style={{ font: `700 11px/1 ${mono}`, letterSpacing: ".2em", color: color.cy }}>SCHEDULE</span>
        <span style={{ flex: 1, height: 1, background: `linear-gradient(90deg,${color.line},transparent)` }} />
        <span style={{ font: `500 10px/1 ${mono}`, color: color.dim }}>{weekdayLabel}</span>
      </div>

      {editable && (
        <div style={{ display: "flex", alignItems: "center", gap: 6, paddingBottom: 12, borderBottom: `1px solid ${color.line}` }}>
          <input type="time" value={start} onChange={(e) => setStart(e.target.value)} style={timeInput} />
          <span style={{ font: `600 9px/1 ${mono}`, color: color.dim }}>TO</span>
          <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} style={timeInput} />
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && add()}
            placeholder="Event…"
            style={{ flex: 1, minWidth: 0, background: "rgba(4,6,12,.6)", border: `1px solid ${color.line}`, color: color.text, font: `500 12px/1 ${disp}`, padding: "6px 7px", outline: "none" }}
          />
          <button onClick={add} style={{ flex: "none", background: "rgba(95,208,255,.12)", border: `1px solid ${color.cy}66`, color: color.cy, font: `700 10px/1 ${mono}`, letterSpacing: ".1em", padding: "7px 9px", cursor: "pointer" }}>
            + ADD
          </button>
        </div>
      )}

      <div style={{ position: "relative", flex: 1, overflowY: "auto", marginTop: 10, minHeight: 0 }}>
        <div style={{ position: "relative", height: 900 }}>
          {/* hour gridlines */}
          {hourLabels.map((h) => (
            <div key={h} style={{ position: "absolute", top: `${pct(h * 60)}%`, left: 0, right: 0, height: 1, background: "rgba(95,175,255,.08)" }}>
              <span style={{ position: "absolute", left: 0, top: -6, font: `600 9px/1 ${mono}`, color: "#3a4658", background: color.panel, paddingRight: 4 }}>
                {hourLabel(h)}
              </span>
            </div>
          ))}
          {items.length === 0 && (
            <div style={{ position: "absolute", top: 16, left: 44, font: `500 11px/1.4 ${mono}`, color: color.faint }}>
              No events{editable ? " — add one above." : "."}
            </div>
          )}
          {/* event blocks */}
          {items.map((e) => {
            const top = pct(e.start);
            const height = Math.max(3.2, pct(e.end) - pct(e.start));
            const c = tagColor(e.tag);
            return (
              <div
                key={e.id}
                style={{
                  position: "absolute",
                  top: `${top}%`,
                  height: `${height}%`,
                  left: 44,
                  right: 4,
                  minHeight: 34,
                  border: `1px solid ${c}66`,
                  borderLeft: `2px solid ${c}`,
                  background: `${c}14`,
                  padding: "5px 8px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 3,
                  overflow: "hidden",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <button
                    onClick={() => editable && startTransition(() => toggleScheduleItem(e.id))}
                    aria-label="toggle done"
                    style={{ width: 10, height: 10, flex: "none", borderRadius: "50%", border: `1px solid ${c}`, background: e.done ? c : "transparent", cursor: editable ? "pointer" : "default", padding: 0 }}
                  />
                  <span style={{ font: `600 9px/1 ${mono}`, letterSpacing: ".06em", color: c }}>{fmt(e.start)}–{fmt(e.end)}</span>
                  <span style={{ flex: 1 }} />
                  {editable && (
                    <button onClick={() => startTransition(() => removeScheduleItem(e.id))} aria-label="delete" style={{ background: "none", border: 0, color: color.faint, font: `600 11px/1 ${mono}`, cursor: "pointer", padding: 0 }}>✕</button>
                  )}
                </div>
                <span style={{ font: `600 12px/1.1 ${disp}`, color: e.done ? color.dim : color.text, textDecoration: e.done ? "line-through" : "none", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {e.title}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const timeInput: React.CSSProperties = {
  background: "rgba(4,6,12,.6)",
  border: `1px solid ${color.line}`,
  color: color.cy,
  font: `600 11px/1 ${mono}`,
  padding: "6px 5px",
  outline: "none",
  colorScheme: "dark",
};
