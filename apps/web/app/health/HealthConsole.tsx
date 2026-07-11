"use client";

import { useState, useTransition } from "react";
import { color } from "@dashboard/ui";
import type { HealthData } from "@/lib/data/health";
import { saveHealthMetrics } from "@/lib/actions/health";
import { DateNav } from "../DateNav";

const mono = "var(--font-mono)";
const disp = "var(--font-display)";

type Field = "calories" | "protein" | "steps" | "sleep";
const FIELDS: { key: Field; label: string; target: number; unit: string }[] = [
  { key: "calories", label: "CALORIES", target: 2200, unit: "" },
  { key: "protein", label: "PROTEIN", target: 140, unit: "g" },
  { key: "steps", label: "STEPS", target: 10000, unit: "" },
  { key: "sleep", label: "SLEEP SCORE", target: 100, unit: "" },
];

export function HealthConsole({ data }: { data: HealthData }) {
  const [, startTransition] = useTransition();
  const [vals, setVals] = useState<Record<Field, string>>({
    calories: data.metrics?.calories?.toString() ?? "",
    protein: data.metrics?.protein?.toString() ?? "",
    steps: data.metrics?.steps?.toString() ?? "",
    sleep: data.metrics?.sleep?.toString() ?? "",
  });

  const num = (s: string) => (s.trim() === "" ? undefined : Number(s));
  const save = () =>
    startTransition(() =>
      saveHealthMetrics({
        date: data.date,
        calories: num(vals.calories),
        protein: num(vals.protein),
        steps: num(vals.steps),
        sleep: num(vals.sleep),
      }),
    );

  const maxWeekSteps = Math.max(1, ...data.week.map((w) => w.steps));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ font: `700 20px/1 ${disp}`, color: color.text }}>HEALTH</span>
        <span style={{ font: `500 10px/1 ${mono}`, letterSpacing: ".18em", color: color.dim }}>MANUAL ENTRY</span>
        <DateNav basePath="/health" date={data.date} today={data.today} />
        <span style={{ flex: 1 }} />
        <button onClick={save} style={{ background: "rgba(95,208,255,.12)", border: `1px solid ${color.cy}`, color: color.cy, font: `700 10px/1 ${mono}`, letterSpacing: ".16em", padding: "9px 14px", cursor: "pointer" }}>SAVE ▸</button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 14 }}>
        {FIELDS.map((f) => {
          const v = num(vals[f.key]) ?? 0;
          const pct = Math.max(0, Math.min(100, (v / f.target) * 100));
          return (
            <div key={f.key} style={{ border: `1px solid ${color.line}`, background: color.panel, padding: "16px 18px" }}>
              <div style={{ font: `600 9px/1 ${mono}`, letterSpacing: ".18em", color: color.dim, marginBottom: 10 }}>{f.label}</div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
                <input
                  value={vals[f.key]}
                  onChange={(e) => setVals((s) => ({ ...s, [f.key]: e.target.value.replace(/[^\d.]/g, "") }))}
                  inputMode="numeric"
                  placeholder="0"
                  style={{ width: 100, background: "rgba(4,6,12,.6)", border: `1px solid ${color.line}`, color: color.cy, font: `700 26px/1 ${disp}`, padding: "4px 8px", outline: "none" }}
                />
                <span style={{ font: `500 11px/1 ${mono}`, color: color.dim }}>/ {f.target.toLocaleString()}{f.unit}</span>
              </div>
              <div style={{ height: 6, background: "rgba(95,175,255,.1)", marginTop: 12, overflow: "hidden" }}>
                <div style={{ width: `${pct}%`, height: "100%", background: `linear-gradient(90deg,${color.vi},${color.cy})`, transition: "width .4s ease" }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* weekly steps */}
      <div style={{ border: `1px solid ${color.line}`, background: color.panel, padding: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
          <span style={{ width: 6, height: 6, background: color.cy, boxShadow: `0 0 8px ${color.cy}` }} />
          <span style={{ font: `700 11px/1 ${mono}`, letterSpacing: ".2em", color: color.cy }}>WEEKLY STEPS</span>
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 10, height: 120 }}>
          {data.week.map((w, i) => (
            <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 6, height: "100%", justifyContent: "flex-end" }}>
              <div style={{ width: "100%", height: `${Math.max(3, (w.steps / maxWeekSteps) * 100)}%`, background: w.isSel ? color.mag : `linear-gradient(180deg,${color.cy},rgba(95,208,255,.2))` }} />
              <span style={{ font: `600 9px/1 ${mono}`, color: w.isSel ? color.mag : color.dim }}>{w.label}</span>
            </div>
          ))}
        </div>
        <div style={{ font: `500 9px/1.4 ${mono}`, color: "#3a4658", marginTop: 12 }}>
          Manual entry today; Apple Health / Google Health sync arrives in P6.
        </div>
      </div>
    </div>
  );
}
