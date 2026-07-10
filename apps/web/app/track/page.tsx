import { ConsoleShell } from "../ConsoleShell";
import { getTrack } from "@/lib/data/track";
import { color, completionColor } from "@dashboard/ui";

const mono = "var(--font-mono)";
const disp = "var(--font-display)";
const DOW = ["S", "M", "T", "W", "T", "F", "S"];

export default async function TrackPage() {
  const data = await getTrack();
  return (
    <ConsoleShell active="track">
      {!data ? (
        <div style={{ border: `1px solid ${color.line}`, background: color.panel, padding: 24, color: color.dim, font: `500 13px/1.6 ${mono}` }}>No session.</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {/* stat cards */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 14 }}>
            <Stat value={String(data.stats.currentStreak)} label="CURRENT STREAK · DAYS" c={color.mag} />
            <Stat value={String(data.stats.bestStreak)} label="BEST STREAK · DAYS" c={color.vi} />
            <Stat value={`${data.stats.avgCompletion}%`} label={`AVG COMPLETION · ${data.stats.daysLogged}D`} c={color.cy} />
            <Stat value={data.stats.lifetimePoints.toLocaleString()} label="LIFETIME RANK POINTS" c={color.grn} />
          </div>

          {/* heatmap */}
          <div style={{ border: `1px solid ${color.line}`, background: color.panel, padding: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
              <span style={{ width: 6, height: 6, background: color.grn, boxShadow: `0 0 8px ${color.grn}` }} />
              <span style={{ font: `700 11px/1 ${mono}`, letterSpacing: ".2em", color: color.grn }}>30-DAY COMPLETION</span>
              <span style={{ flex: 1 }} />
              <Legend c={color.grn} t=">90%" />
              <Legend c={color.yellow} t="50–90%" />
              <Legend c="#ff6b6b" t="<50%" />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 6, marginBottom: 6 }}>
              {DOW.map((d, i) => (
                <span key={i} style={{ textAlign: "center", font: `600 9px/1 ${mono}`, color: "#3a4658" }}>{d}</span>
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
                  <div key={i} style={{ aspectRatio: "1", minHeight: 40, border: `1px solid ${c.isToday ? color.cy : bc}`, background: bg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2 }}>
                    <span style={{ font: `600 11px/1 ${disp}`, color: has ? color.text : color.faint }}>{day}</span>
                    <span style={{ font: `600 8px/1 ${mono}`, color: has ? completionColor(c.completion!) : "#3a4658" }}>{has ? `${c.completion}%` : "·"}</span>
                  </div>
                );
              })}
            </div>
            <div style={{ font: `500 9px/1.4 ${mono}`, color: "#3a4658", marginTop: 12 }}>
              Populated by the nightly rollover — cells fill in as days are settled into daily_records.
            </div>
          </div>
        </div>
      )}
    </ConsoleShell>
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
