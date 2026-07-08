"use client";

import { useOptimistic, useState, useTransition } from "react";
import { score, computeProgress, rankInfo } from "@dashboard/engine";
import { color } from "@dashboard/ui";
import type { HomeData } from "@/lib/data/home";
import {
  toggleHabit,
  addHabit,
  removeHabit,
  addTask,
  toggleTask,
  removeTask,
} from "@/lib/actions/home";
import { signOut } from "@/lib/auth/actions";

const mono = "var(--font-mono)";
const disp = "var(--font-display)";

export function HomeConsole({ data }: { data: HomeData }) {
  const [isPending, startTransition] = useTransition();

  const [habits, applyHabit] = useOptimistic(
    data.habits,
    (state, u: { id: string; done: boolean }) =>
      state.map((h) => (h.id === u.id ? { ...h, done: u.done } : h)),
  );
  const [tasks, applyTask] = useOptimistic(
    data.tasks,
    (state, u: { id: string; done: boolean }) =>
      state.map((t) => (t.id === u.id ? { ...t, done: u.done } : t)),
  );

  // Derived client-side from optimistic state (pure engine) → the meter moves instantly.
  const s = score({ habits, tasks, streak: data.streak });
  const progress = computeProgress(habits, tasks);
  const rank = rankInfo(data.lifetimePoints + s.change);

  const hDone = habits.filter((h) => h.done).length;
  const tDone = tasks.filter((t) => t.done).length;

  const [newHabit, setNewHabit] = useState("");
  const [newTask, setNewTask] = useState("");

  const onToggleHabit = (id: string, done: boolean) =>
    startTransition(async () => {
      applyHabit({ id, done: !done });
      await toggleHabit(id, data.date);
    });
  const onToggleTask = (id: string, done: boolean) =>
    startTransition(async () => {
      applyTask({ id, done: !done });
      await toggleTask(id);
    });
  const onAddHabit = () => {
    const name = newHabit.trim();
    if (!name) return;
    setNewHabit("");
    startTransition(() => addHabit(name));
  };
  const onAddTask = () => {
    const name = newTask.trim();
    if (!name) return;
    setNewTask("");
    startTransition(() => addTask({ name, date: data.date }));
  };

  const sfmt = (n: number) => (n >= 0 ? "+" : "−") + Math.abs(Math.round(n * 10) / 10);

  return (
    <main style={{ minHeight: "100vh", background: color.bg, padding: "32px clamp(16px,4vw,64px)" }}>
      <div
        style={{
          maxWidth: 1200,
          margin: "0 auto",
          border: "1px solid rgba(95,175,255,.22)",
          background: color.console,
          backgroundImage:
            "linear-gradient(rgba(95,175,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(95,175,255,.035) 1px,transparent 1px)",
          backgroundSize: "44px 44px, 44px 44px",
          padding: "clamp(16px,3vw,26px)",
        }}
      >
        {/* HEADER */}
        <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, paddingBottom: 16, borderBottom: `1px solid ${color.line}` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 24, height: 28, border: `2px solid ${color.cy}`, borderBottom: "none", clipPath: "polygon(0 0,100% 0,100% 64%,50% 100%,0 64%)", boxShadow: `0 0 12px ${color.cy}80` }} />
            <div>
              <div style={{ font: `700 16px/1 ${disp}`, letterSpacing: ".26em", color: color.text }}>OPERATIVE&nbsp;CONSOLE</div>
              <div style={{ font: `500 9px/1 ${mono}`, letterSpacing: ".24em", color: color.dim, marginTop: 4 }}>{data.date}</div>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 14px", border: `1px solid ${color.line}`, background: "rgba(95,175,255,.05)" }}>
              <span style={{ font: `600 11px/1 ${mono}`, letterSpacing: ".14em", color: color.vi }}>{rank.name} · R{rank.r}</span>
              <span style={{ width: 1, height: 14, background: color.line }} />
              <span style={{ font: `700 13px/1 ${disp}`, color: color.cy }}>{Math.round(data.lifetimePoints + s.change).toLocaleString()}<span style={{ font: `500 9px/1 ${mono}`, color: color.dim }}>&nbsp;PTS</span></span>
            </div>
            <span style={{ font: `500 11px/1 ${mono}`, color: color.dim }}>{data.email}</span>
            <form action={signOut}>
              <button type="submit" style={{ background: "transparent", border: `1px solid ${color.line}`, color: color.dim, font: `700 9px/1 ${mono}`, letterSpacing: ".16em", padding: "6px 10px", cursor: "pointer" }}>SIGN OUT</button>
            </form>
          </div>
        </header>

        {/* PROGRESS BAR */}
        <div style={{ display: "flex", alignItems: "center", gap: 16, padding: "12px 4px", margin: "16px 0" }}>
          <span style={{ font: `700 11px/1 ${mono}`, letterSpacing: ".2em", color: color.cy }}>DAY&apos;S PROGRESS</span>
          <div style={{ flex: 1, height: 12, background: "rgba(95,175,255,.1)", position: "relative", overflow: "hidden" }}>
            <div style={{ width: `${progress}%`, height: "100%", background: `linear-gradient(90deg,${color.vi},${color.cy})`, transition: "width .5s cubic-bezier(.2,.8,.2,1)" }} />
          </div>
          <span style={{ font: `700 22px/1 ${disp}`, color: color.cy, minWidth: 56, textAlign: "right" }}>{progress}%</span>
        </div>

        {/* GRID */}
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 18, alignItems: "start" }}>
          {/* LEFT: habits + tasks */}
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            {/* HABITS */}
            <Panel accent={color.cy} title="DAILY HABITS" meta={`${hDone}/${habits.length}`} extra={<GateChip open={s.gate} />}>
              {habits.map((h) => (
                <Row key={h.id} done={h.done} label={h.name} onToggle={() => onToggleHabit(h.id, h.done)} onDelete={() => startTransition(() => removeHabit(h.id))} points="+20" />
              ))}
              {habits.length < 5 && (
                <AddRow value={newHabit} onChange={setNewHabit} onAdd={onAddHabit} placeholder="New habit…" accent={color.cy} />
              )}
            </Panel>

            {/* TASKS */}
            <Panel accent={color.vi} title="TODAY'S TASKS" meta={`${tDone}/${tasks.length}`} extra={<span style={{ font: `600 9px/1 ${mono}`, color: color.faint }}>POOL 60</span>}>
              {tasks.length === 0 && <Empty text="No tasks yet." />}
              {tasks.map((t) => (
                <Row key={t.id} done={t.done} label={t.name} onToggle={() => onToggleTask(t.id, t.done)} onDelete={() => startTransition(() => removeTask(t.id))} />
              ))}
              <AddRow value={newTask} onChange={setNewTask} onAdd={onAddTask} placeholder="New task…" accent={color.vi} />
            </Panel>
          </div>

          {/* RIGHT: dial + ledger */}
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ position: "relative", border: `1px solid rgba(95,175,255,.3)`, background: color.panel, padding: "24px 20px", display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
              <span style={{ font: `700 12px/1 ${mono}`, letterSpacing: ".26em", color: color.cy, alignSelf: "flex-start" }}>DAY&apos;S PROGRESS</span>
              <div style={{ position: "relative", width: 220, height: 220, marginTop: 8 }}>
                <div style={{ position: "absolute", inset: 0, borderRadius: "50%", background: `conic-gradient(${color.cy} ${progress * 3.6}deg, rgba(95,175,255,.1) 0deg)`, transition: "background .5s cubic-bezier(.2,.8,.2,1)", WebkitMask: "radial-gradient(circle, transparent 78px, #000 79px)", mask: "radial-gradient(circle, transparent 78px, #000 79px)" }} />
                <div style={{ position: "absolute", inset: 30, borderRadius: "50%", background: "radial-gradient(circle at 50% 38%,#0b1018,#06070c)", border: `1px solid rgba(95,175,255,.18)`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                  <span style={{ font: `700 60px/.85 ${disp}`, color: color.text }}>{progress}<span style={{ font: `600 22px/1 ${disp}`, color: color.cy }}>%</span></span>
                  <span style={{ font: `500 9px/1 ${mono}`, letterSpacing: ".22em", color: color.dim, marginTop: 6 }}>COMPLETE</span>
                </div>
              </div>
              <div style={{ display: "flex", gap: 28, marginTop: 4 }}>
                <Stat value={`${hDone}/${habits.length}`} label="HABITS" c={color.cy} />
                <Stat value={`${tDone}/${tasks.length}`} label="TASKS" c={color.vi} />
              </div>
            </div>

            {/* SCORE LEDGER */}
            <Panel accent={color.vi} title="TODAY'S SCORE" extra={<GateChip open={s.gate} />}>
              <LedgerRow label="Habits" meta={`${s.hDone} × 20`} value={sfmt(s.hPts)} c={color.cy} />
              <LedgerRow label="Daily deficit" value="−100" c={color.red} />
              <LedgerRow label="Task pool" meta={s.gate ? `${tDone}/${tasks.length}` : "gate closed"} value={sfmt(s.taskEarned)} c={s.gate ? color.cy : color.faint} dim={!s.gate} />
              <LedgerRow label="All-tasks bonus" value={sfmt(s.bonus)} c={s.bonus ? color.grn : color.faint} dim={!s.bonus} />
              {!s.gate && s.held > 0 && (
                <div style={{ display: "flex", gap: 8, padding: "7px 9px", background: "rgba(255,177,61,.08)", border: "1px solid rgba(255,177,61,.28)", margin: "2px 0" }}>
                  <span style={{ font: `600 9px/1 ${mono}`, letterSpacing: ".1em", color: color.amber }}>⧗ HELD {sfmt(s.held)}</span>
                  <span style={{ flex: 1 }} />
                  <span style={{ font: `500 8px/1.3 ${mono}`, color: color.dim }}>OPEN GATE TMR · 50%</span>
                </div>
              )}
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 4, paddingTop: 9, borderTop: `1px solid ${color.line}` }}>
                <span style={{ font: `700 11px/1 ${mono}`, letterSpacing: ".14em", color: color.dim }}>NET</span>
                <span style={{ flex: 1 }} />
                <span style={{ font: `700 15px/1 ${disp}`, color: s.net >= 0 ? color.grn : color.red }}>{sfmt(s.net)}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ font: `500 10px/1 ${mono}`, color: color.dim }}>× STREAK {s.m.toFixed(2)}</span>
                <span style={{ flex: 1 }} />
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 11px", background: s.change >= 0 ? "rgba(61,240,160,.08)" : "rgba(255,122,122,.08)", border: `1px solid ${s.change >= 0 ? "rgba(61,240,160,.3)" : "rgba(255,122,122,.3)"}` }}>
                <span style={{ font: `700 11px/1 ${mono}`, letterSpacing: ".14em", color: color.text }}>RANK POINTS TODAY</span>
                <span style={{ flex: 1 }} />
                <span style={{ font: `700 16px/1 ${disp}`, color: s.change >= 0 ? color.grn : color.red }}>{sfmt(s.change)}</span>
              </div>
            </Panel>
          </div>
        </div>
        <div style={{ font: `500 9px/1.4 ${mono}`, color: "#3a4658", marginTop: 16, opacity: isPending ? 1 : 0.5 }}>
          {isPending ? "◇ syncing…" : "◇ live · schedule + journal land next"}
        </div>
      </div>
    </main>
  );
}

// ---------- small presentational helpers ----------

function Panel({ accent, title, meta, extra, children }: { accent: string; title: string; meta?: string; extra?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div style={{ border: `1px solid ${color.line}`, background: color.panel, padding: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
        <span style={{ width: 6, height: 6, background: accent, boxShadow: `0 0 8px ${accent}` }} />
        <span style={{ font: `700 11px/1 ${mono}`, letterSpacing: ".2em", color: accent }}>{title}</span>
        {extra}
        <span style={{ flex: 1, height: 1, background: `linear-gradient(90deg,${color.line},transparent)` }} />
        {meta && <span style={{ font: `500 10px/1 ${mono}`, color: color.dim }}>{meta}</span>}
      </div>
      {children}
    </div>
  );
}

function Row({ done, label, onToggle, onDelete, points }: { done: boolean; label: string; onToggle: () => void; onDelete: () => void; points?: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, borderTop: "1px solid rgba(95,175,255,.07)" }}>
      <button onClick={onToggle} style={{ display: "flex", alignItems: "center", gap: 12, flex: 1, minWidth: 0, textAlign: "left", background: "none", border: 0, padding: "11px 2px", cursor: "pointer" }}>
        <span style={{ width: 16, height: 16, flex: "none", display: "inline-flex", alignItems: "center", justifyContent: "center", font: `700 10px/1 ${mono}`, border: `1px solid ${done ? color.cy : color.faint}`, background: done ? "rgba(95,208,255,.12)" : "transparent", color: color.cy }}>{done ? "✓" : ""}</span>
        <span style={{ flex: 1, font: `500 14px/1.2 ${disp}`, color: done ? color.dim : color.text, textDecoration: done ? "line-through" : "none", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
        {points && <span style={{ font: `600 9px/1 ${mono}`, letterSpacing: ".12em", color: "#3a4658" }}>{points}</span>}
      </button>
      <button onClick={onDelete} aria-label="delete" style={{ background: "none", border: 0, color: color.faint, font: `600 12px/1 ${mono}`, padding: "0 4px", cursor: "pointer" }}>✕</button>
    </div>
  );
}

function AddRow({ value, onChange, onAdd, placeholder, accent }: { value: string; onChange: (v: string) => void; onAdd: () => void; placeholder: string; accent: string }) {
  return (
    <div style={{ display: "flex", gap: 6, marginTop: 10, borderTop: "1px solid rgba(95,175,255,.07)", paddingTop: 10 }}>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && onAdd()}
        placeholder={placeholder}
        style={{ flex: 1, minWidth: 0, background: "rgba(4,6,12,.6)", border: `1px solid ${color.line}`, color: color.text, font: `500 13px/1 ${disp}`, padding: "8px 9px", outline: "none" }}
      />
      <button onClick={onAdd} style={{ flex: "none", background: `${accent}1f`, border: `1px solid ${accent}66`, color: accent, font: `700 10px/1 ${mono}`, letterSpacing: ".14em", padding: "0 12px", cursor: "pointer" }}>+ ADD</button>
    </div>
  );
}

function GateChip({ open }: { open: boolean }) {
  const c = open ? color.grn : color.amber;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5, font: `600 8px/1 ${mono}`, letterSpacing: ".12em", color: c, border: `1px solid ${c}55`, padding: "3px 6px" }}>
      <span style={{ width: 5, height: 5, borderRadius: "50%", background: c }} />GATE {open ? "OPEN" : "CLOSED"}
    </span>
  );
}

function Stat({ value, label, c }: { value: string; label: string; c: string }) {
  return (
    <div>
      <div style={{ font: `700 26px/1 ${disp}`, color: c }}>{value}</div>
      <div style={{ font: `500 9px/1 ${mono}`, letterSpacing: ".16em", color: color.dim, marginTop: 4 }}>{label}</div>
    </div>
  );
}

function LedgerRow({ label, meta, value, c, dim }: { label: string; meta?: string; value: string; c: string; dim?: boolean }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "5px 0", opacity: dim ? 0.5 : 1 }}>
      <span style={{ font: `500 12px/1 ${disp}`, color: color.text }}>{label}</span>
      {meta && <span style={{ font: `600 9px/1 ${mono}`, color: color.dim }}>{meta}</span>}
      <span style={{ flex: 1, borderBottom: "1px dotted rgba(95,175,255,.18)" }} />
      <span style={{ font: `700 13px/1 ${disp}`, color: c }}>{value}</span>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <div style={{ font: `500 11px/1.4 ${mono}`, color: color.faint, padding: "10px 2px" }}>{text}</div>;
}
