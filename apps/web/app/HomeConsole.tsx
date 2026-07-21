"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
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
import { Calendar } from "./Calendar";
import { Schedule } from "./Schedule";
import { TabStrip } from "./TabStrip";

const mono = "var(--font-mono)";
const disp = "var(--font-display)";

/**
 * Eases a number toward `target` with cubic ease-out via rAF (the handoff's dial /
 * points motion). First mount counts up from 0 over `mountDuration`. Subsequent
 * target changes ease over `duration`. Never snaps.
 */
function useEase(target: number, duration: number, mountDuration?: number): number {
  const [val, setVal] = useState(mountDuration != null ? 0 : target);
  const raf = useRef(0);
  const mounted = useRef(false);
  useEffect(() => {
    // Reduced motion: snap straight to the value, no animation.
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      mounted.current = true;
      setVal(target);
      return;
    }
    const from = mounted.current ? val : mountDuration != null ? 0 : target;
    const dur = mounted.current ? duration : (mountDuration ?? duration);
    mounted.current = true;
    const to = target;
    if (Math.abs(to - from) < 0.5) {
      setVal(to);
      return;
    }
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      setVal(from + (to - from) * e);
      if (k < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);
  return val;
}

export function HomeConsole({ data }: { data: HomeData }) {
  const router = useRouter();
  const isToday = data.isToday;
  const [isPending, startTransition] = useTransition();
  const [calOpen, setCalOpen] = useState(false);

  const [habits, applyHabit] = useOptimistic(
    data.habits,
    (state, u: { id: string; done: boolean }) => state.map((h) => (h.id === u.id ? { ...h, done: u.done } : h)),
  );
  const [tasks, applyTask] = useOptimistic(
    data.tasks,
    (state, u: { id: string; done: boolean }) => state.map((t) => (t.id === u.id ? { ...t, done: u.done } : t)),
  );

  // Derived client-side from optimistic state (pure engine) → the meter moves instantly.
  const s = score({ habits, tasks, streak: data.streak });
  const progress = computeProgress(habits, tasks);
  const livePts = data.lifetimePoints + s.change;
  const rank = rankInfo(livePts);
  const hDone = habits.filter((h) => h.done).length;
  const tDone = tasks.filter((t) => t.done).length;

  // Animations
  const dialVal = useEase(progress, 650, 1300);
  const ptsVal = useEase(livePts, 500, 1300);
  const dialShown = Math.round(dialVal);
  const ptsShown = Math.round(ptsVal);

  const [clock, setClock] = useState("");
  useEffect(() => {
    const tick = () => setClock(new Date().toLocaleTimeString("en-GB", { hour12: false }));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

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
  const pickDate = (key: string) => {
    setCalOpen(false);
    router.push(key === data.today ? "/" : `/?date=${key}`);
  };

  const sfmt = (n: number) => (n >= 0 ? "+" : "−") + Math.abs(Math.round(n * 10) / 10);

  // date-strip derivations
  const [dy, dm, dd] = data.date.split("-").map(Number);
  const dObj = new Date(dy!, dm! - 1, dd!);
  const weekday = dObj.toLocaleDateString("en-US", { weekday: "long" }).toUpperCase();
  const monthName = dObj.toLocaleDateString("en-US", { month: "long" }).toUpperCase();
  const dayOfYear = Math.floor((dObj.getTime() - new Date(dy!, 0, 0).getTime()) / 86400000);
  const streakDays = data.streak.posStreakPrev;

  const conn = [
    { label: "G-CAL", c: color.faint },
    { label: "HEALTH", c: color.faint },
    { label: "CANVAS", c: color.faint },
  ];

  return (
    <main style={{ minHeight: "100vh", background: color.bg, padding: "max(28px, env(safe-area-inset-top)) clamp(12px,3vw,56px) max(28px, env(safe-area-inset-bottom))" }}>
      <div
        style={{
          position: "relative",
          maxWidth: 1480,
          margin: "0 auto",
          overflow: "hidden",
          border: "1px solid rgba(95,175,255,.22)",
          background: color.console,
          backgroundImage:
            "linear-gradient(rgba(95,175,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(95,175,255,.035) 1px,transparent 1px)",
          backgroundSize: "44px 44px, 44px 44px",
          padding: "clamp(16px,2.4vw,26px)",
        }}
      >
        {/* ambient scanline */}
        <div aria-hidden style={{ position: "absolute", inset: "0 0 auto 0", height: 140, pointerEvents: "none", zIndex: 0, opacity: 0.5, background: "linear-gradient(180deg,rgba(95,208,255,.10),transparent)", animation: "scanmove 7s linear infinite" }} />

        {/* TOP BAR */}
        <header style={{ position: "relative", zIndex: 2, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, paddingBottom: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 24, height: 28, border: `2px solid ${color.cy}`, borderBottom: "none", clipPath: "polygon(0 0,100% 0,100% 64%,50% 100%,0 64%)", boxShadow: `0 0 12px ${color.cy}80` }} />
            <div>
              <div style={{ font: `700 16px/1 ${disp}`, letterSpacing: ".26em", color: color.text }}>SYNAPSE&nbsp;OS</div>
              <div style={{ font: `500 9px/1 ${mono}`, letterSpacing: ".24em", color: color.dim, marginTop: 4 }}>OPERATIVE CONSOLE</div>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              {conn.map((c) => (
                <div key={c.label} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{ width: 7, height: 7, borderRadius: "50%", background: c.c }} />
                  <span style={{ font: `500 9px/1 ${mono}`, letterSpacing: ".12em", color: color.dim }}>{c.label}</span>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 12px", border: `1px solid ${color.line}`, background: "rgba(95,175,255,.05)" }}>
              <span style={{ font: `600 10px/1 ${mono}`, letterSpacing: ".14em", color: color.vi }}>{rank.name} · R{rank.r}</span>
              <span style={{ width: 1, height: 14, background: color.line }} />
              <span style={{ font: `700 12px/1 ${disp}`, color: color.cy }}>{ptsShown.toLocaleString()}<span style={{ font: `500 8px/1 ${mono}`, color: color.dim }}>&nbsp;PTS</span></span>
              <span style={{ width: 1, height: 14, background: color.line }} />
              <span style={{ font: `600 10px/1 ${mono}`, color: color.mag }}>🔥 {streakDays}d</span>
            </div>
            <span style={{ font: `500 11px/1 ${mono}`, color: color.dim }}>{data.email}</span>
            <form action={signOut}>
              <button type="submit" style={{ background: "transparent", border: `1px solid ${color.line}`, color: color.dim, font: `700 9px/1 ${mono}`, letterSpacing: ".16em", padding: "6px 10px", cursor: "pointer" }}>SIGN OUT</button>
            </form>
          </div>
        </header>

        <TabStrip active="home" />

        {/* RANK BANNER */}
        <div style={{ position: "relative", zIndex: 2, display: "flex", alignItems: "center", flexWrap: "wrap", marginTop: 8, border: "1px solid rgba(180,140,255,.3)", background: `linear-gradient(90deg,rgba(180,140,255,.12),rgba(95,208,255,.04) 55%,transparent),${color.panel}` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 22px", borderRight: `1px solid ${color.line}` }}>
            <div style={{ width: 34, height: 40, flex: "none", border: `2px solid ${color.vi}`, borderBottom: "none", clipPath: "polygon(0 0,100% 0,100% 64%,50% 100%,0 64%)", boxShadow: `0 0 14px ${color.vi}80`, display: "flex", justifyContent: "center", paddingTop: 5, font: `700 14px/1 ${disp}`, color: color.vi }}>{rank.r}</div>
            <div>
              <div style={{ font: `700 21px/1 ${disp}`, letterSpacing: ".14em", color: color.text }}>{rank.name}</div>
              <div style={{ font: `500 9px/1 ${mono}`, letterSpacing: ".22em", color: color.dim, marginTop: 5 }}>RANK {rank.r} · TIER {rank.tier}</div>
            </div>
          </div>
          <div style={{ flex: 1, minWidth: 260, padding: "12px 24px", display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
              <span style={{ font: `700 32px/1 ${disp}`, color: color.cy, textShadow: `0 0 18px ${color.cy}59` }}>{ptsShown.toLocaleString()}</span>
              <span style={{ font: `600 9px/1 ${mono}`, letterSpacing: ".18em", color: color.dim }}>RANK POINTS</span>
              <span style={{ flex: 1 }} />
              <span style={{ font: `500 9px/1 ${mono}`, letterSpacing: ".12em", color: color.dim }}>{rank.nextLabel} · {rank.toNext.toLocaleString()}</span>
            </div>
            <div style={{ height: 8, background: "rgba(95,175,255,.1)", position: "relative", overflow: "hidden" }}>
              <div style={{ width: `${rank.pct}%`, height: "100%", background: `linear-gradient(90deg,${color.vi},${color.cy})`, transition: "width .6s cubic-bezier(.2,.8,.2,1)" }} />
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "12px 20px", borderLeft: `1px solid ${color.line}` }}>
            <span style={{ font: `700 18px/1 ${disp}`, color: s.change >= 0 ? color.grn : color.red, animation: s.change < 0 ? "glitch 2.4s infinite" : "none" }}>{s.change >= 0 ? "▲" : "▼"} {sfmt(s.change)}</span>
            <span style={{ font: `500 8px/1 ${mono}`, letterSpacing: ".14em", color: color.dim }}>RANK PTS TODAY</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "12px 22px", borderLeft: `1px solid ${color.line}` }}>
            <span style={{ font: `700 20px/1 ${disp}`, color: color.mag }}>🔥 {streakDays}</span>
            <span style={{ font: `500 8px/1 ${mono}`, letterSpacing: ".14em", color: color.dim }}>STREAK</span>
          </div>
        </div>

        {/* DATE STRIP — lifted above the later same-z-index sections while the
            calendar dropdown is open, so it doesn't render underneath them. */}
        <div style={{ position: "relative", zIndex: calOpen ? 50 : 2, display: "flex", alignItems: "center", gap: 26, flexWrap: "wrap", padding: "12px 2px 14px" }}>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 12 }}>
            <span style={{ font: `700 66px/.8 ${disp}`, letterSpacing: "-.02em", color: color.text, textShadow: `0 0 24px ${color.cy}40` }}>{dd}</span>
            <div style={{ paddingBottom: 4, position: "relative" }}>
              <button onClick={() => setCalOpen((o) => !o)} style={{ display: "flex", alignItems: "center", gap: 9, background: "rgba(95,208,255,.06)", border: `1px solid ${color.line}`, padding: "6px 11px", cursor: "pointer", font: `700 16px/1 ${disp}`, letterSpacing: ".16em", color: color.cy }}>
                <span>{monthName} {dy}</span>
                <span style={{ font: `700 9px/1 ${mono}`, color: color.dim }}>▼</span>
              </button>
              <div style={{ font: `500 10px/1 ${mono}`, letterSpacing: ".28em", color: color.dim, marginTop: 9 }}>{weekday} · DAY {dayOfYear} / 365</div>
              {calOpen && <Calendar selected={data.date} today={data.today} onPick={pickDate} onClose={() => setCalOpen(false)} />}
            </div>
          </div>
          <div style={{ flex: 1, minWidth: 160, height: 46, position: "relative", overflow: "hidden", borderLeft: `1px solid ${color.line}`, borderRight: `1px solid ${color.line}` }}>
            <svg viewBox="0 0 600 48" preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
              <polyline points="0,24 40,18 70,30 110,8 150,38 190,22 230,26 270,12 310,34 350,20 390,28 430,16 470,32 510,22 550,26 600,24" fill="none" stroke="rgba(95,208,255,.28)" strokeWidth="1.2" />
              <polyline points="0,24 40,18 70,30 110,8 150,38 190,22 230,26 270,12 310,34 350,20 390,28 430,16 470,32 510,22 550,26 600,24" fill="none" stroke={color.cy} strokeWidth="2" pathLength={100} strokeDasharray="14 86" strokeLinecap="round" style={{ animation: "datasweep 3s linear infinite", filter: `drop-shadow(0 0 4px ${color.cy}cc)` }} />
            </svg>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ font: `500 10px/1.4 ${mono}`, letterSpacing: ".12em", color: color.dim, minHeight: 14 }}>SYS&nbsp;TIME&nbsp;{clock}</div>
            <div style={{ font: `500 10px/1.4 ${mono}`, letterSpacing: ".12em", color: "#3a4658" }}>{data.timezone}</div>
          </div>
        </div>

        {/* PROGRESS BAR */}
        <div style={{ position: "relative", zIndex: 2, display: "flex", alignItems: "center", gap: 16, padding: "12px 16px", marginBottom: 18, background: color.panel, border: `1px solid ${color.line}` }}>
          <span style={{ font: `700 11px/1 ${mono}`, letterSpacing: ".2em", color: color.cy }}>DAY&apos;S PROGRESS</span>
          <div style={{ flex: 1, height: 12, background: "rgba(95,175,255,.1)", position: "relative", overflow: "hidden" }}>
            <div style={{ width: `${dialVal}%`, height: "100%", background: `linear-gradient(90deg,${color.vi},${color.cy})` }} />
          </div>
          <span style={{ font: `700 22px/1 ${disp}`, color: color.cy, minWidth: 56, textAlign: "right" }}>{dialShown}%</span>
        </div>

        {/* MAIN GRID */}
        <div className="home-grid" style={{ position: "relative", zIndex: 2 }}>
          {/* LEFT */}
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <Panel accent={color.cy} title="DAILY HABITS" meta={`${hDone}/${habits.length}`} extra={<GateChip open={s.gate} />}>
              {habits.map((h) => (
                <Row key={h.id} done={h.done} label={h.name} locked={!isToday} onToggle={() => onToggleHabit(h.id, h.done)} onDelete={() => startTransition(() => removeHabit(h.id))} points="+20" />
              ))}
              {isToday && habits.length < 5 && <AddRow value={newHabit} onChange={setNewHabit} onAdd={onAddHabit} placeholder="New habit…" accent={color.cy} />}
              <div style={{ font: `500 9px/1.4 ${mono}`, letterSpacing: ".04em", color: "#3a4658", marginTop: 10, paddingTop: 10, borderTop: "1px solid rgba(95,175,255,.07)" }}>
                {s.gate ? "GATE OPEN · task points unlocked" : `GATE CLOSED · ${5 - hDone} more habit${5 - hDone === 1 ? "" : "s"} to unlock tasks`}
              </div>
            </Panel>

            <Panel accent={color.vi} title="TODAY'S TASKS" meta={`${tDone}/${tasks.length}`} extra={<span style={{ font: `600 9px/1 ${mono}`, color: color.faint }}>POOL 60{tasks.length ? ` · ${Math.round((60 / tasks.length) * 10) / 10}/ea` : ""}</span>}>
              {tasks.length === 0 && <Empty text="No tasks yet." />}
              {tasks.map((t) => (
                <Row key={t.id} done={t.done} label={t.name} tag={t.tag} locked={!isToday} onToggle={() => onToggleTask(t.id, t.done)} onDelete={() => startTransition(() => removeTask(t.id))} />
              ))}
              {isToday && <AddRow value={newTask} onChange={setNewTask} onAdd={onAddTask} placeholder="New task…" accent={color.vi} />}
            </Panel>
          </div>

          {/* CENTER */}
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ position: "relative", border: "1px solid rgba(95,175,255,.3)", background: `radial-gradient(80% 80% at 50% 40%,rgba(40,70,130,.22),${color.panel})`, padding: "24px 20px" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
                <span style={{ font: `700 12px/1 ${mono}`, letterSpacing: ".26em", color: color.cy }}>DAY&apos;S PROGRESS</span>
                <span style={{ font: `500 9px/1 ${mono}`, letterSpacing: ".16em", color: color.dim }}>HABITS · TASKS</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 34, flexWrap: "wrap" }}>
                <div style={{ position: "relative", width: 240, height: 240, flex: "none" }}>
                  <div style={{ position: "absolute", inset: 0, borderRadius: "50%", background: `conic-gradient(from -90deg, ${color.cy} ${dialVal * 3.6}deg, rgba(95,175,255,.1) 0deg)`, WebkitMask: "radial-gradient(circle, transparent 84px, #000 85px)", mask: "radial-gradient(circle, transparent 84px, #000 85px)" }} />
                  <div style={{ position: "absolute", inset: 30, borderRadius: "50%", background: "radial-gradient(circle at 50% 38%,#0b1018,#06070c)", border: "1px solid rgba(95,175,255,.18)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                    <span style={{ font: `700 64px/.85 ${disp}`, color: color.text, textShadow: `0 0 26px ${color.cy}66` }}>{dialShown}<span style={{ font: `600 22px/1 ${disp}`, color: color.cy }}>%</span></span>
                    <span style={{ font: `500 9px/1 ${mono}`, letterSpacing: ".22em", color: color.dim, marginTop: 6 }}>COMPLETE</span>
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <Stat value={`${hDone}/${habits.length}`} label="HABITS DONE" c={color.cy} />
                  <Stat value={`${tDone}/${tasks.length}`} label="TASKS DONE" c={color.vi} />
                </div>
              </div>
            </div>

            {/* SCORE LEDGER */}
            <Panel accent={color.vi} title="TODAY'S SCORE" extra={<GateChip open={s.gate} />}>
              {isToday ? (
                <>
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
                    <span style={{ font: `700 11px/1 ${mono}`, letterSpacing: ".14em", color: color.dim }}>NET SCORE</span>
                    <span style={{ flex: 1 }} />
                    <span style={{ font: `700 15px/1 ${disp}`, color: s.net >= 0 ? color.grn : color.red }}>{sfmt(s.net)}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{ font: `500 10px/1 ${mono}`, color: color.dim }}>× STREAK {s.m.toFixed(2)}</span>
                    <span style={{ font: `600 9px/1 ${mono}`, letterSpacing: ".1em", color: s.positive ? color.grn : color.red }}>{s.positive ? "POS" : "NEG"} · {s.streakLen}D</span>
                    <span style={{ flex: 1 }} />
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 11px", background: s.change >= 0 ? "rgba(61,240,160,.08)" : "rgba(255,122,122,.08)", border: `1px solid ${s.change >= 0 ? "rgba(61,240,160,.3)" : "rgba(255,122,122,.3)"}` }}>
                    <span style={{ font: `700 11px/1 ${mono}`, letterSpacing: ".14em", color: color.text }}>RANK POINTS TODAY</span>
                    <span style={{ flex: 1 }} />
                    <span style={{ font: `700 16px/1 ${disp}`, color: s.change >= 0 ? color.grn : color.red }}>{sfmt(s.change)}</span>
                  </div>
                </>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 12, padding: "14px 4px" }}>
                  <div style={{ font: `500 12px/1.5 ${disp}`, color: "#8c98ab" }}>Scoring runs on the current day only. You&apos;re viewing a past or future date.</div>
                  <button onClick={() => pickDate(data.today)} style={{ background: "rgba(95,208,255,.1)", border: `1px solid ${color.cy}66`, color: color.cy, font: `700 10px/1 ${mono}`, letterSpacing: ".14em", padding: "9px 14px", cursor: "pointer" }}>JUMP TO TODAY ↩</button>
                </div>
              )}
            </Panel>
          </div>

          {/* RIGHT: schedule */}
          <Schedule date={data.date} items={data.schedule} editable={isToday} weekdayLabel={`${weekday.slice(0, 3)} ${dd}`} />
        </div>

        <div style={{ position: "relative", zIndex: 2, font: `500 9px/1.4 ${mono}`, color: "#3a4658", marginTop: 16, opacity: isPending ? 1 : 0.55 }}>
          {isPending ? "◇ syncing…" : "◇ live · P3 HOME"}
        </div>
      </div>
    </main>
  );
}

// ---------- presentational helpers ----------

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

function Row({ done, label, tag, points, locked, onToggle, onDelete }: { done: boolean; label: string; tag?: string; points?: string; locked?: boolean; onToggle: () => void; onDelete: () => void }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, borderTop: "1px solid rgba(95,175,255,.07)" }}>
      <button onClick={locked ? undefined : onToggle} disabled={locked} aria-pressed={done} style={{ display: "flex", alignItems: "center", gap: 12, flex: 1, minWidth: 0, textAlign: "left", background: "none", border: 0, padding: "11px 2px", cursor: locked ? "default" : "pointer", opacity: locked ? 0.75 : 1 }}>
        <span style={{ width: 16, height: 16, flex: "none", display: "inline-flex", alignItems: "center", justifyContent: "center", font: `700 10px/1 ${mono}`, border: `1px solid ${done ? color.cy : color.faint}`, background: done ? "rgba(95,208,255,.12)" : "transparent", color: color.cy }}>{done ? "✓" : ""}</span>
        <span style={{ flex: 1, font: `500 14px/1.2 ${disp}`, color: done ? color.dim : color.text, textDecoration: done ? "line-through" : "none", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
        {tag && <span style={{ font: `600 8px/1 ${mono}`, letterSpacing: ".1em", color: color.dim, border: `1px solid ${color.line}`, padding: "2px 5px" }}>{tag}</span>}
        {points && <span style={{ font: `600 9px/1 ${mono}`, letterSpacing: ".12em", color: "#3a4658" }}>{points}</span>}
      </button>
      {!locked && <button onClick={onDelete} aria-label={`Delete ${label}`} style={{ background: "none", border: 0, color: color.faint, font: `600 12px/1 ${mono}`, padding: "0 4px", cursor: "pointer" }}>✕</button>}
    </div>
  );
}

function AddRow({ value, onChange, onAdd, placeholder, accent }: { value: string; onChange: (v: string) => void; onAdd: () => void; placeholder: string; accent: string }) {
  return (
    <div style={{ display: "flex", gap: 6, marginTop: 10, borderTop: "1px solid rgba(95,175,255,.07)", paddingTop: 10 }}>
      <input value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => e.key === "Enter" && onAdd()} placeholder={placeholder} style={{ flex: 1, minWidth: 0, background: "rgba(4,6,12,.6)", border: `1px solid ${color.line}`, color: color.text, font: `500 13px/1 ${disp}`, padding: "8px 9px", outline: "none" }} />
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
      <div style={{ font: `700 28px/1 ${disp}`, color: c }}>{value}</div>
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
