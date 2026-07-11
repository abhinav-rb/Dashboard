"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { color } from "@dashboard/ui";
import type { JournalData } from "@/lib/data/journal";
import { addJournalEntry, deleteJournalEntry } from "@/lib/actions/journal";
import { DateNav } from "../DateNav";

const mono = "var(--font-mono)";
const disp = "var(--font-display)";
const MOODS = ["FOCUSED", "CALM", "TIRED", "PROUD", "CURIOUS"] as const;
const moodColor: Record<string, string> = {
  FOCUSED: color.cy,
  CALM: color.grn,
  TIRED: color.amber,
  PROUD: color.vi,
  CURIOUS: color.mag,
};

export function WriteConsole({ data }: { data: JournalData }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [mood, setMood] = useState<string>("FOCUSED");

  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const send = () => {
    const t = text.trim();
    if (!t) return;
    setTitle("");
    setText("");
    startTransition(() => addJournalEntry({ date: data.date, title: title.trim() || undefined, mood, text: t }));
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <span style={{ font: `700 20px/1 ${disp}`, color: color.text }}>WRITE</span>
        <span style={{ font: `500 10px/1 ${mono}`, letterSpacing: ".2em", color: color.dim }}>DAILY JOURNAL</span>
        <span style={{ flex: 1 }} />
        <DateNav basePath="/write" date={data.date} today={data.today} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.5fr) minmax(0,1fr)", gap: 18, alignItems: "start" }}>
      {/* editor + day entries */}
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ border: `1px solid ${color.line}`, background: color.panel, padding: 16 }}>
          <div style={{ font: `500 11px/1.5 ${mono}`, color: color.dim, borderLeft: `2px solid ${color.cy}`, paddingLeft: 10, marginBottom: 14 }}>
            What moved the needle today — and what got in the way?
          </div>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Entry title…" style={{ width: "100%", background: "rgba(4,6,12,.6)", border: `1px solid ${color.line}`, color: color.text, font: `600 16px/1 ${disp}`, padding: "10px 12px", outline: "none", marginBottom: 10 }} />
          <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Write…" rows={7} style={{ width: "100%", resize: "vertical", background: "rgba(4,6,12,.6)", border: `1px solid ${color.line}`, color: color.text, font: `400 14px/1.6 ${disp}`, padding: "10px 12px", outline: "none" }} />
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
            {MOODS.map((m) => {
              const on = m === mood;
              const c = moodColor[m];
              return (
                <button key={m} onClick={() => setMood(m)} style={{ font: `600 9px/1 ${mono}`, letterSpacing: ".1em", padding: "6px 9px", cursor: "pointer", border: `1px solid ${on ? c : color.line}`, background: on ? `${c}22` : "transparent", color: on ? c : color.dim }}>{m}</button>
              );
            })}
            <span style={{ flex: 1 }} />
            <span style={{ font: `500 10px/1 ${mono}`, color: color.dim }}>{words} words</span>
            <button onClick={send} style={{ background: "rgba(95,208,255,.12)", border: `1px solid ${color.cy}`, color: color.cy, font: `700 11px/1 ${mono}`, letterSpacing: ".18em", padding: "9px 16px", cursor: "pointer" }}>SEND ▸</button>
          </div>
        </div>

        <div style={{ border: `1px solid ${color.line}`, background: color.panel, padding: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
            <span style={{ width: 6, height: 6, background: color.cy, boxShadow: `0 0 8px ${color.cy}` }} />
            <span style={{ font: `700 11px/1 ${mono}`, letterSpacing: ".2em", color: color.cy }}>ENTRIES · {data.date}</span>
          </div>
          {data.entries.length === 0 && <div style={{ font: `500 11px/1.4 ${mono}`, color: color.faint, padding: "8px 2px" }}>No entries for this day yet.</div>}
          {data.entries.map((e) => (
            <div key={e.id} style={{ borderTop: "1px solid rgba(95,175,255,.07)", padding: "12px 2px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ font: `600 10px/1 ${mono}`, color: color.dim }}>{e.time}</span>
                <span style={{ font: `600 14px/1 ${disp}`, color: color.text }}>{e.title}</span>
                {e.mood && <span style={{ font: `600 8px/1 ${mono}`, letterSpacing: ".1em", color: moodColor[e.mood] ?? color.dim, border: `1px solid ${(moodColor[e.mood] ?? color.dim)}66`, padding: "2px 5px" }}>{e.mood}</span>}
                <span style={{ flex: 1 }} />
                <button onClick={() => startTransition(() => deleteJournalEntry(e.id))} aria-label="delete" style={{ background: "none", border: 0, color: color.faint, font: `600 11px/1 ${mono}`, cursor: "pointer" }}>✕</button>
              </div>
              <div style={{ font: `400 13px/1.6 ${disp}`, color: "#aeb9cc", marginTop: 6, whiteSpace: "pre-wrap" }}>{e.text}</div>
            </div>
          ))}
        </div>
      </div>

      {/* history */}
      <div style={{ border: `1px solid ${color.line}`, background: color.panel, padding: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
          <span style={{ width: 6, height: 6, background: color.vi, boxShadow: `0 0 8px ${color.vi}` }} />
          <span style={{ font: `700 11px/1 ${mono}`, letterSpacing: ".2em", color: color.vi }}>JOURNAL HISTORY</span>
        </div>
        {data.history.length === 0 && <div style={{ font: `500 11px/1.4 ${mono}`, color: color.faint, padding: "8px 2px" }}>Nothing written yet.</div>}
        {data.history.map((e) => (
          <button key={e.id} onClick={() => router.push(e.date === data.today ? "/write" : `/write?date=${e.date}`)} style={{ display: "block", width: "100%", textAlign: "left", borderTop: "1px solid rgba(95,175,255,.07)", padding: "10px 2px", background: "none", border: 0, cursor: "pointer" }}>
            <div style={{ display: "flex", gap: 8, alignItems: "baseline" }}>
              <span style={{ font: `600 9px/1 ${mono}`, color: color.dim }}>{e.date}</span>
              <span style={{ font: `600 13px/1 ${disp}`, color: color.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.title}</span>
            </div>
          </button>
        ))}
      </div>
      </div>
    </div>
  );
}
