"use client";

import { useState, useTransition } from "react";
import { RANKS } from "@dashboard/config";
import { rankInfo } from "@dashboard/engine";
import { color } from "@dashboard/ui";
import { addHabit, removeHabit, renameHabit } from "@/lib/actions/home";

const mono = "var(--font-mono)";
const disp = "var(--font-display)";

export function AccountConsole({
  habits,
  lifetimePoints,
  posStreak,
  bestStreak,
}: {
  habits: { id: string; name: string }[];
  lifetimePoints: number;
  posStreak: number;
  bestStreak: number;
}) {
  const rank = rankInfo(lifetimePoints);
  const [, startTransition] = useTransition();
  const [newHabit, setNewHabit] = useState("");

  const ladder = [...RANKS].sort((a, b) => a.r - b.r); // Rank 1 (top) → Rank 8

  const onAdd = () => {
    const n = newHabit.trim();
    if (!n) return;
    setNewHabit("");
    startTransition(() => addHabit(n));
  };
  const onRename = (id: string, name: string, current: string) => {
    const n = name.trim();
    if (!n || n === current) return;
    startTransition(() => renameHabit(id, n));
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* profile hero */}
      <div style={{ display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap", border: "1px solid rgba(180,140,255,.3)", background: `linear-gradient(90deg,rgba(180,140,255,.12),transparent),${color.panel}`, padding: "18px 22px" }}>
        <div style={{ width: 44, height: 52, flex: "none", border: `2px solid ${color.vi}`, borderBottom: "none", clipPath: "polygon(0 0,100% 0,100% 64%,50% 100%,0 64%)", boxShadow: `0 0 16px ${color.vi}80`, display: "flex", justifyContent: "center", paddingTop: 7, font: `700 18px/1 ${disp}`, color: color.vi }}>{rank.r}</div>
        <div style={{ flex: 1, minWidth: 200 }}>
          <div style={{ font: `700 26px/1 ${disp}`, letterSpacing: ".1em", color: color.text }}>{rank.name}</div>
          <div style={{ font: `500 10px/1 ${mono}`, letterSpacing: ".22em", color: color.dim, marginTop: 6 }}>RANK {rank.r} · TIER {rank.tier} · {rank.nextLabel} {rank.toNext.toLocaleString()}</div>
        </div>
        <Stat label="LIFETIME PTS" value={lifetimePoints.toLocaleString()} c={color.cy} />
        <Stat label="STREAK" value={`🔥 ${posStreak}`} c={color.mag} />
        <Stat label="BEST" value={String(bestStreak)} c={color.vi} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))", gap: 18, alignItems: "start" }}>
        {/* rank ladder */}
        <Panel accent={color.vi} title="RANK LADDER">
          {ladder.map((r) => {
            const you = r.r === rank.r;
            return (
              <div key={r.r} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 12px", borderTop: "1px solid rgba(95,175,255,.07)", background: you ? "rgba(95,208,255,.08)" : "transparent", borderLeft: you ? `2px solid ${color.cy}` : "2px solid transparent" }}>
                <span style={{ font: `700 12px/1 ${mono}`, color: you ? color.cy : color.dim, width: 28 }}>R{r.r}</span>
                <span style={{ flex: 1, font: `600 14px/1 ${disp}`, letterSpacing: ".06em", color: you ? color.text : "#8c98ab" }}>{r.name}</span>
                <span style={{ font: `600 10px/1 ${mono}`, color: you ? color.cy : color.dim }}>{you ? `TIER ${rank.tier}` : `${r.start.toLocaleString()} PTS`}</span>
                {you && <span style={{ font: `600 8px/1 ${mono}`, letterSpacing: ".14em", color: color.cy, border: `1px solid ${color.cy}66`, padding: "3px 6px" }}>YOU</span>}
              </div>
            );
          })}
        </Panel>

        {/* habit manager */}
        <Panel accent={color.cy} title="DAILY HABITS" meta={`${habits.length}/5`}>
          {habits.map((h) => (
            <div key={h.id} style={{ display: "flex", alignItems: "center", gap: 8, borderTop: "1px solid rgba(95,175,255,.07)", padding: "8px 2px" }}>
              <input
                defaultValue={h.name}
                onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                onBlur={(e) => onRename(h.id, e.target.value, h.name)}
                style={{ flex: 1, minWidth: 0, background: "transparent", border: "1px solid transparent", color: color.text, font: `500 14px/1 ${disp}`, padding: "6px 6px", outline: "none" }}
                onFocus={(e) => (e.target.style.borderColor = color.line)}
              />
              <button onClick={() => startTransition(() => removeHabit(h.id))} aria-label="remove" style={{ background: "none", border: 0, color: color.faint, font: `600 12px/1 ${mono}`, cursor: "pointer", padding: "0 4px" }}>✕</button>
            </div>
          ))}
          {habits.length >= 5 ? (
            <div style={{ font: `600 9px/1 ${mono}`, letterSpacing: ".14em", color: color.amber, marginTop: 12, paddingTop: 10, borderTop: "1px solid rgba(95,175,255,.07)" }}>CAP REACHED · 5 MAX</div>
          ) : (
            <div style={{ display: "flex", gap: 6, marginTop: 12, paddingTop: 10, borderTop: "1px solid rgba(95,175,255,.07)" }}>
              <input value={newHabit} onChange={(e) => setNewHabit(e.target.value)} onKeyDown={(e) => e.key === "Enter" && onAdd()} placeholder="New habit…" style={{ flex: 1, minWidth: 0, background: "rgba(4,6,12,.6)", border: `1px solid ${color.line}`, color: color.text, font: `500 13px/1 ${disp}`, padding: "8px 9px", outline: "none" }} />
              <button onClick={onAdd} style={{ flex: "none", background: `${color.cy}1f`, border: `1px solid ${color.cy}66`, color: color.cy, font: `700 10px/1 ${mono}`, letterSpacing: ".14em", padding: "0 12px", cursor: "pointer" }}>+ ADD</button>
            </div>
          )}
        </Panel>

        {/* scoring model reference */}
        <Panel accent={color.grn} title="SCORING MODEL">
          {[
            ["Habits (5 × 20)", "+100"],
            ["Daily deficit", "−100"],
            ["Task pool", "+60"],
            ["All-tasks bonus", "+25"],
            ["Max daily net", "+85"],
            ["Streak multiplier", "up to ×2.5"],
            ["Held-points grace", "1 day · 50%"],
          ].map(([k, v]) => (
            <div key={k} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 0", borderTop: "1px solid rgba(95,175,255,.07)" }}>
              <span style={{ font: `500 12px/1 ${disp}`, color: color.text }}>{k}</span>
              <span style={{ flex: 1, borderBottom: "1px dotted rgba(95,175,255,.18)" }} />
              <span style={{ font: `700 12px/1 ${disp}`, color: color.cy }}>{v}</span>
            </div>
          ))}
        </Panel>
      </div>
    </div>
  );
}

function Panel({ accent, title, meta, children }: { accent: string; title: string; meta?: string; children: React.ReactNode }) {
  return (
    <div style={{ border: `1px solid ${color.line}`, background: color.panel, padding: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
        <span style={{ width: 6, height: 6, background: accent, boxShadow: `0 0 8px ${accent}` }} />
        <span style={{ font: `700 11px/1 ${mono}`, letterSpacing: ".2em", color: accent }}>{title}</span>
        <span style={{ flex: 1, height: 1, background: `linear-gradient(90deg,${color.line},transparent)` }} />
        {meta && <span style={{ font: `500 10px/1 ${mono}`, color: color.dim }}>{meta}</span>}
      </div>
      {children}
    </div>
  );
}

function Stat({ label, value, c }: { label: string; value: string; c: string }) {
  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ font: `700 22px/1 ${disp}`, color: c }}>{value}</div>
      <div style={{ font: `500 8px/1 ${mono}`, letterSpacing: ".16em", color: color.dim, marginTop: 4 }}>{label}</div>
    </div>
  );
}
