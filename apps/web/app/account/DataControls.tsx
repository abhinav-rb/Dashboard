"use client";

import { useActionState, useState, useTransition } from "react";
import { color } from "@dashboard/ui";
import { exportMyData, deleteMyAccount, type DeleteState } from "@/lib/actions/account";

const mono = "var(--font-mono)";
const disp = "var(--font-display)";

/** Privacy controls on ACCOUNT: export all your data, or delete your account. */
export function DataControls() {
  const [, startTransition] = useTransition();
  const [exportMsg, setExportMsg] = useState("");
  const [state, action, pending] = useActionState<DeleteState, FormData>(deleteMyAccount, {});
  const [confirming, setConfirming] = useState(false);

  const doExport = () =>
    startTransition(async () => {
      setExportMsg("Preparing…");
      try {
        const { json } = await exportMyData();
        const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = "synapseos-export.json";
        a.click();
        URL.revokeObjectURL(url);
        setExportMsg("Downloaded.");
      } catch (e) {
        setExportMsg((e as Error).message);
      }
    });

  return (
    <div style={{ border: `1px solid ${color.line}`, background: color.panel, padding: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
        <span style={{ width: 6, height: 6, background: color.amber, boxShadow: `0 0 8px ${color.amber}` }} />
        <span style={{ font: `700 11px/1 ${mono}`, letterSpacing: ".2em", color: color.amber }}>DATA &amp; PRIVACY</span>
      </div>

      {/* Export */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", paddingBottom: 14, borderBottom: `1px solid rgba(95,175,255,.07)` }}>
        <div>
          <div style={{ font: `600 12px/1 ${disp}`, color: color.text }}>Export my data</div>
          <div style={{ font: `500 10px/1.4 ${mono}`, color: color.dim, marginTop: 3 }}>Download everything as JSON (secrets excluded).</div>
        </div>
        <span style={{ flex: 1 }} />
        {exportMsg && <span style={{ font: `500 10px/1 ${mono}`, color: color.dim }}>{exportMsg}</span>}
        <button onClick={doExport} style={{ background: "rgba(95,208,255,.12)", border: `1px solid ${color.cy}66`, color: color.cy, font: `700 9px/1 ${mono}`, letterSpacing: ".12em", padding: "8px 12px", cursor: "pointer" }}>EXPORT</button>
      </div>

      {/* Delete */}
      <div style={{ paddingTop: 14 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <div>
            <div style={{ font: `600 12px/1 ${disp}`, color: color.red }}>Delete my account</div>
            <div style={{ font: `500 10px/1.4 ${mono}`, color: color.dim, marginTop: 3 }}>Permanent. Removes your account and all data.</div>
          </div>
          <span style={{ flex: 1 }} />
          {!confirming && (
            <button onClick={() => setConfirming(true)} style={{ background: "transparent", border: `1px solid ${color.red}66`, color: color.red, font: `700 9px/1 ${mono}`, letterSpacing: ".12em", padding: "8px 12px", cursor: "pointer" }}>DELETE…</button>
          )}
        </div>
        {confirming && (
          <form action={action} style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginTop: 10 }}>
            <span style={{ font: `500 10px/1.4 ${mono}`, color: color.dim }}>
              Type <span style={{ color: color.red, fontWeight: 700 }}>DELETE</span> to confirm:
            </span>
            <input name="confirm" autoComplete="off" placeholder="DELETE" style={{ background: "rgba(4,6,12,.6)", border: `1px solid ${color.line}`, color: color.text, font: `600 12px/1 ${mono}`, padding: "8px 10px", outline: "none", width: 120 }} />
            <button type="submit" disabled={pending} style={{ background: `${color.red}1f`, border: `1px solid ${color.red}`, color: color.red, font: `700 9px/1 ${mono}`, letterSpacing: ".12em", padding: "8px 12px", cursor: "pointer" }}>{pending ? "…" : "CONFIRM DELETE"}</button>
            <button type="button" onClick={() => setConfirming(false)} style={{ background: "transparent", border: `1px solid ${color.line}`, color: color.dim, font: `700 9px/1 ${mono}`, letterSpacing: ".12em", padding: "8px 12px", cursor: "pointer" }}>CANCEL</button>
            {state.error && <div style={{ width: "100%", font: `500 10px/1.4 ${mono}`, color: color.red }}>{state.error}</div>}
          </form>
        )}
      </div>
    </div>
  );
}
