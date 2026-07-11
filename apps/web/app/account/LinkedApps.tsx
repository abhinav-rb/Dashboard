"use client";

import { useActionState, useState, useTransition } from "react";
import { color } from "@dashboard/ui";
import type { SourceStatus } from "@/lib/data/integrations";
import { connectCanvas, disconnectSource, syncCanvas, type IntegrationState } from "@/lib/actions/integrations";

const mono = "var(--font-mono)";
const disp = "var(--font-display)";

export function LinkedApps({ sources }: { sources: SourceStatus[] }) {
  const canvas = sources.find((s) => s.provider === "canvas");
  const [state, action, pending] = useActionState<IntegrationState, FormData>(connectCanvas, {});
  const [, startTransition] = useTransition();
  const [syncMsg, setSyncMsg] = useState("");

  const doSync = () =>
    startTransition(async () => {
      try {
        const r = await syncCanvas();
        setSyncMsg(`Imported ${r.count} item(s) → tasks.`);
      } catch (e) {
        setSyncMsg((e as Error).message);
      }
    });

  return (
    <div style={{ border: `1px solid ${color.line}`, background: color.panel, padding: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
        <span style={{ width: 6, height: 6, background: color.grn, boxShadow: `0 0 8px ${color.grn}` }} />
        <span style={{ font: `700 11px/1 ${mono}`, letterSpacing: ".2em", color: color.grn }}>LINKED APPS</span>
      </div>

      {/* Canvas */}
      <div style={{ borderTop: "1px solid rgba(95,175,255,.07)", padding: "12px 0" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
          <span style={{ font: `600 13px/1 ${disp}`, color: color.text }}>Canvas LMS</span>
          <span style={{ font: `600 8px/1 ${mono}`, letterSpacing: ".1em", color: canvas ? color.grn : color.faint, border: `1px solid ${(canvas ? color.grn : color.faint)}66`, padding: "2px 6px" }}>{canvas ? "CONNECTED" : "OFF"}</span>
        </div>
        {canvas ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <span style={{ font: `500 10px/1 ${mono}`, color: color.dim }}>{String((canvas.meta as { institutionUrl?: string }).institutionUrl ?? "")}</span>
            <span style={{ flex: 1 }} />
            <button onClick={doSync} style={{ background: "rgba(95,208,255,.12)", border: `1px solid ${color.cy}66`, color: color.cy, font: `700 9px/1 ${mono}`, letterSpacing: ".12em", padding: "7px 10px", cursor: "pointer" }}>SYNC ASSIGNMENTS</button>
            <button onClick={() => startTransition(() => disconnectSource("canvas"))} style={{ background: "transparent", border: `1px solid ${color.red}55`, color: color.red, font: `700 9px/1 ${mono}`, letterSpacing: ".12em", padding: "7px 10px", cursor: "pointer" }}>DISCONNECT</button>
            {syncMsg && <div style={{ width: "100%", font: `500 10px/1.4 ${mono}`, color: color.dim, marginTop: 4 }}>{syncMsg}</div>}
          </div>
        ) : (
          <form action={action} style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            <input name="institutionUrl" placeholder="https://<school>.instructure.com" style={inp(220)} />
            <input name="token" type="password" placeholder="Access token" autoComplete="off" style={inp(160)} />
            <button type="submit" disabled={pending} style={{ background: "rgba(180,140,255,.12)", border: `1px solid ${color.vi}`, color: color.vi, font: `700 9px/1 ${mono}`, letterSpacing: ".12em", padding: "0 12px", cursor: "pointer" }}>{pending ? "…" : "CONNECT"}</button>
            {state.error && <div style={{ width: "100%", font: `500 10px/1.4 ${mono}`, color: color.red }}>{state.error}</div>}
          </form>
        )}
      </div>

      {/* Google Calendar / Health — OAuth setup required */}
      {[
        ["Google Calendar", "Pull events into your schedule + AI day-planning."],
        ["Apple / Google Health", "Sync steps, sleep, and nutrition into HEALTH."],
      ].map(([name, note]) => (
        <div key={name} style={{ borderTop: "1px solid rgba(95,175,255,.07)", padding: "12px 0", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <div>
            <div style={{ font: `600 13px/1 ${disp}`, color: color.text }}>{name}</div>
            <div style={{ font: `500 10px/1.4 ${mono}`, color: color.dim, marginTop: 3 }}>{note}</div>
          </div>
          <span style={{ flex: 1 }} />
          <span style={{ font: `600 9px/1 ${mono}`, letterSpacing: ".1em", color: color.amber, border: `1px solid ${color.amber}55`, padding: "5px 8px" }}>OAUTH SETUP REQUIRED</span>
        </div>
      ))}
    </div>
  );
}

const inp = (w: number): React.CSSProperties => ({
  flex: `1 1 ${w}px`,
  minWidth: 120,
  background: "rgba(4,6,12,.6)",
  border: `1px solid ${color.line}`,
  color: color.text,
  font: `500 12px/1 ${disp}`,
  padding: "8px 9px",
  outline: "none",
});
