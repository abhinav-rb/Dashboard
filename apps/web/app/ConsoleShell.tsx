import { color } from "@dashboard/ui";
import { signOut } from "@/lib/auth/actions";
import { getHeader } from "@/lib/data/header";
import { getSources } from "@/lib/data/integrations";
import { TabStrip } from "./TabStrip";

const mono = "var(--font-mono)";
const disp = "var(--font-display)";

const DOTS: [string, string][] = [
  ["G-CAL", "google-calendar"],
  ["HEALTH", "google-health"],
  ["CANVAS", "canvas"],
];

/**
 * Shared console frame for non-HOME tabs: outer panel + grid + top bar (rank chip,
 * email, sign out) + the tab strip. HOME renders its own animated top bar but the
 * same TabStrip. Server component — loads the lightweight header state.
 */
export async function ConsoleShell({ active, children }: { active: string; children: React.ReactNode }) {
  const [h, sources] = await Promise.all([getHeader(), getSources()]);
  const connected = new Set(sources.filter((s) => s.status === "connected").map((s) => s.provider));
  const conn: [string, string][] = DOTS.map(([label, provider]) => [label, connected.has(provider) ? color.grn : color.faint]);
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
        <header style={{ position: "relative", zIndex: 2, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, paddingBottom: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 24, height: 28, border: `2px solid ${color.cy}`, borderBottom: "none", clipPath: "polygon(0 0,100% 0,100% 64%,50% 100%,0 64%)", boxShadow: `0 0 12px ${color.cy}80` }} />
            <div>
              <div style={{ font: `700 16px/1 ${disp}`, letterSpacing: ".26em", color: color.text }}>SYNAPSE&nbsp;OS</div>
              <div style={{ font: `500 9px/1 ${mono}`, letterSpacing: ".24em", color: color.dim, marginTop: 4 }}>OPERATIVE CONSOLE</div>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              {conn.map(([label, c]) => (
                <div key={label} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{ width: 7, height: 7, borderRadius: "50%", background: c }} />
                  <span style={{ font: `500 9px/1 ${mono}`, letterSpacing: ".12em", color: color.dim }}>{label}</span>
                </div>
              ))}
            </div>
            {h && (
              <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 12px", border: `1px solid ${color.line}`, background: "rgba(95,175,255,.05)" }}>
                <span style={{ font: `600 10px/1 ${mono}`, letterSpacing: ".14em", color: color.vi }}>{h.rank.name} · R{h.rank.r}</span>
                <span style={{ width: 1, height: 14, background: color.line }} />
                <span style={{ font: `700 12px/1 ${disp}`, color: color.cy }}>{h.lifetimePoints.toLocaleString()}<span style={{ font: `500 8px/1 ${mono}`, color: color.dim }}>&nbsp;PTS</span></span>
                <span style={{ width: 1, height: 14, background: color.line }} />
                <span style={{ font: `600 10px/1 ${mono}`, color: color.mag }}>🔥 {h.posStreak}d</span>
              </div>
            )}
            {h && <span style={{ font: `500 11px/1 ${mono}`, color: color.dim }}>{h.email}</span>}
            <form action={signOut}>
              <button type="submit" style={{ background: "transparent", border: `1px solid ${color.line}`, color: color.dim, font: `700 9px/1 ${mono}`, letterSpacing: ".16em", padding: "6px 10px", cursor: "pointer" }}>SIGN OUT</button>
            </form>
          </div>
        </header>

        <TabStrip active={active} />

        <div style={{ position: "relative", zIndex: 2 }}>{children}</div>
      </div>
    </main>
  );
}
