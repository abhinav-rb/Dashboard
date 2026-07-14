import { color, completionColor } from "@dashboard/ui";
import type { TrackData, HabitConsistency } from "@/lib/data/track";

const mono = "var(--font-mono)";
const disp = "var(--font-display)";
const DOW = ["S", "M", "T", "W", "T", "F", "S"];

export function TrackView({ data }: { data: TrackData }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* stat cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 14 }}>
        <Stat value={String(data.stats.currentStreak)} label="CURRENT STREAK · DAYS" c={color.mag} />
        <Stat value={String(data.stats.bestStreak)} label="BEST STREAK · DAYS" c={color.vi} />
        <Stat value={`${data.stats.avgCompletion}%`} label={`AVG COMPLETION · ${data.stats.daysLogged}D`} c={color.cy} />
        <Stat value={data.stats.lifetimePoints.toLocaleString()} label="LIFETIME RANK POINTS" c={color.grn} />
      </div>

      {/* compact heatmap */}
      <div style={{ border: `1px solid ${color.line}`, background: color.panel, padding: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
          <span style={{ width: 6, height: 6, background: color.grn, boxShadow: `0 0 8px ${color.grn}` }} />
          <span style={{ font: `700 11px/1 ${mono}`, letterSpacing: ".2em", color: color.grn }}>30-DAY COMPLETION</span>
          <span style={{ flex: 1 }} />
          <Legend c={color.grn} t=">90%" />
          <Legend c={color.yellow} t="50–90%" />
          <Legend c="#ff6b6b" t="<50%" />
        </div>
        {/* full-width heatmap: cells fill the row, showing the date + completion % */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 6, marginBottom: 6 }}>
          {DOW.map((d, i) => (
            <span key={`h${i}`} style={{ textAlign: "center", font: `600 9px/1 ${mono}`, color: "#3a4658" }}>{d}</span>
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 6 }}>
          {data.cells.map((c, i) => {
            if (!c.date) return <span key={i} />;
            const has = c.completion !== null;
            const bg = has ? `${completionColor(c.completion!)}2e` : "rgba(95,175,255,.04)";
            const bc = has ? `${completionColor(c.completion!)}88` : "rgba(95,175,255,.1)";
            const day = Number(c.date.slice(8));
            return (
              <div key={i} title={`${c.date}${has ? ` · ${c.completion}%` : " · no data"}`} style={{ aspectRatio: "1", minHeight: 46, border: `1px solid ${c.isToday ? color.cy : bc}`, background: bg, boxShadow: c.isToday ? `0 0 8px ${color.cy}55` : "none", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3 }}>
                <span style={{ font: `600 13px/1 ${disp}`, color: has ? color.text : color.faint }}>{day}</span>
                <span style={{ font: `600 9px/1 ${mono}`, color: has ? completionColor(c.completion!) : "#3a4658" }}>{has ? `${c.completion}%` : "·"}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* two trend charts */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))", gap: 14 }}>
        <ChartPanel
          title="COMPLETION %"
          c={color.cy}
          values={data.trend.map((t) => t.completion)}
          max={100}
          suffix="%"
          empty={data.trend.every((t) => t.completion === null)}
        />
        <ChartPanel
          title="RANK POINTS EARNED"
          c={color.grn}
          values={data.trend.map((t) => t.points)}
          max={Math.max(1, ...data.trend.map((t) => t.points))}
          empty={data.trend.every((t) => t.points === 0)}
        />
      </div>

      {/* per-habit consistency */}
      <div style={{ border: `1px solid ${color.line}`, background: color.panel, padding: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
          <span style={{ width: 6, height: 6, background: color.vi, boxShadow: `0 0 8px ${color.vi}` }} />
          <span style={{ font: `700 11px/1 ${mono}`, letterSpacing: ".2em", color: color.vi }}>HABIT CONSISTENCY · 30D</span>
        </div>
        {data.habits.length === 0 ? (
          <div style={{ font: `500 11px/1.5 ${mono}`, color: color.faint }}>No active habits yet.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {data.habits.map((h, i) => (
              <HabitBar key={i} h={h} />
            ))}
          </div>
        )}
      </div>

      <div style={{ font: `500 9px/1.4 ${mono}`, color: "#3a4658" }}>
        Heatmap & completion fill in as days are settled into daily_records by the nightly rollover; points come from points_ledger.
      </div>
    </div>
  );
}

function Stat({ value, label, c }: { value: string; label: string; c: string }) {
  return (
    <div style={{ border: `1px solid ${color.line}`, background: color.panel, padding: "16px 18px" }}>
      <div style={{ font: `700 30px/1 ${disp}`, color: c }}>{value}</div>
      <div style={{ font: `500 9px/1 ${mono}`, letterSpacing: ".14em", color: color.dim, marginTop: 6 }}>{label}</div>
    </div>
  );
}

function Legend({ c, t }: { c: string; t: string }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
      <span style={{ width: 8, height: 8, background: c }} />
      <span style={{ font: `500 8px/1 ${mono}`, color: color.dim }}>{t}</span>
    </span>
  );
}

/** Inline SVG area chart. `values` is one entry per day (null = gap, no record). */
function ChartPanel({ title, c, values, max, suffix, empty }: { title: string; c: string; values: (number | null)[]; max: number; suffix?: string; empty: boolean }) {
  const W = 300;
  const H = 84;
  const PAD_T = 8;
  const PAD_B = 6;
  const n = values.length;
  const x = (i: number) => (n <= 1 ? 0 : (i / (n - 1)) * W);
  const y = (v: number) => H - PAD_B - (Math.min(v, max) / max) * (H - PAD_T - PAD_B);

  // build contiguous runs of non-null points so gaps break the line
  const runs: { i: number; v: number }[][] = [];
  let cur: { i: number; v: number }[] = [];
  values.forEach((v, i) => {
    if (v === null) {
      if (cur.length) runs.push(cur), (cur = []);
    } else cur.push({ i, v });
  });
  if (cur.length) runs.push(cur);

  const peak = Math.max(0, ...values.filter((v): v is number => v !== null));

  return (
    <div style={{ border: `1px solid ${color.line}`, background: color.panel, padding: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
        <span style={{ width: 6, height: 6, background: c, boxShadow: `0 0 8px ${c}` }} />
        <span style={{ font: `700 11px/1 ${mono}`, letterSpacing: ".2em", color: c }}>{title}</span>
        <span style={{ flex: 1 }} />
        <span style={{ font: `600 10px/1 ${mono}`, color: color.dim }}>PEAK {Math.round(peak).toLocaleString()}{suffix ?? ""}</span>
      </div>
      {empty ? (
        <div style={{ height: H, display: "flex", alignItems: "center", justifyContent: "center", font: `500 11px/1 ${mono}`, color: color.faint }}>No data yet</div>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" style={{ display: "block", overflow: "visible" }}>
          <line x1="0" y1={H - PAD_B} x2={W} y2={H - PAD_B} stroke={color.line} strokeWidth="1" />
          {runs.map((run, ri) => {
            const line = run.map((p) => `${x(p.i)},${y(p.v)}`).join(" ");
            const area = `${x(run[0]!.i)},${H - PAD_B} ` + line + ` ${x(run[run.length - 1]!.i)},${H - PAD_B}`;
            return (
              <g key={ri}>
                <polygon points={area} fill={c} fillOpacity="0.14" />
                {run.length > 1 && <polyline points={line} fill="none" stroke={c} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />}
                {run.map((p, pi) => (
                  <circle key={pi} cx={x(p.i)} cy={y(p.v)} r="2" fill={c} />
                ))}
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

function HabitBar({ h }: { h: HabitConsistency }) {
  const c = h.consistency >= 80 ? color.grn : h.consistency >= 50 ? color.yellow : "#ff6b6b";
  return (
    <div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 5 }}>
        <span style={{ font: `600 12px/1 ${disp}`, color: color.text, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{h.name}</span>
        {h.streak > 0 && <span style={{ font: `600 10px/1 ${mono}`, color: color.mag }}>🔥 {h.streak}</span>}
        <span style={{ font: `700 12px/1 ${mono}`, color: c }}>{h.consistency}%</span>
      </div>
      <div style={{ height: 7, background: "rgba(95,175,255,.06)", border: `1px solid ${color.line}` }}>
        <div style={{ width: `${h.consistency}%`, height: "100%", background: c, boxShadow: `0 0 6px ${c}88` }} />
      </div>
    </div>
  );
}
