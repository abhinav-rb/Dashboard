"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { color } from "@dashboard/ui";
import type { SourceStatus } from "@/lib/data/integrations";
import { connectCanvas, disconnectSource, syncCanvas, syncGoogleCalendar, syncGoogleHealth, type IntegrationState } from "@/lib/actions/integrations";

const mono = "var(--font-mono)";
const disp = "var(--font-display)";

export function LinkedApps({ sources }: { sources: SourceStatus[] }) {
  const canvas = sources.find((s) => s.provider === "canvas");
  const gcal = sources.find((s) => s.provider === "google-calendar");
  const ghealth = sources.find((s) => s.provider === "google-health");
  const router = useRouter();
  const [state, action, pending] = useActionState<IntegrationState, FormData>(connectCanvas, {});
  const [, startTransition] = useTransition();
  const [syncMsg, setSyncMsg] = useState("");
  const [gMsg, setGMsg] = useState("");
  const [ghMsg, setGhMsg] = useState("");
  const popupRef = useRef<Window | null>(null);

  const doSync = () =>
    startTransition(async () => {
      try {
        const r = await syncCanvas();
        setSyncMsg(`Imported ${r.count} item(s) → tasks.`);
      } catch (e) {
        setSyncMsg((e as Error).message);
      }
    });

  const doGoogleSync = () =>
    startTransition(async () => {
      try {
        const r = await syncGoogleCalendar();
        setGMsg(`Imported ${r.count} event(s) → your schedule (next 7 days). Auto-syncs nightly.`);
      } catch (e) {
        setGMsg((e as Error).message);
      }
    });

  const doGoogleHealthSync = () =>
    startTransition(async () => {
      try {
        const r = await syncGoogleHealth();
        setGhMsg(r.fields.length ? `Synced ${r.fields.join(", ")} for today.` : "Connected, but no data yet — make sure a Fitbit/Pixel Watch (and MyFitnessPal, for food) is feeding Google Health.");
      } catch (e) {
        setGhMsg((e as Error).message);
      }
    });

  // Start a Google OAuth flow. Desktop uses a centered popup; on mobile (and if a
  // popup is blocked / we're in an in-app webview where window.open returns null),
  // fall back to a top-level full-page redirect — the closer page then routes back
  // to /account. (Google also rejects OAuth inside embedded webviews.)
  const openPopup = (path: string) => {
    const isMobile = typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    if (isMobile) {
      window.location.href = path;
      return;
    }
    const w = 500;
    const h = 640;
    const left = window.screenX + Math.max(0, (window.outerWidth - w) / 2);
    const top = window.screenY + Math.max(0, (window.outerHeight - h) / 2);
    const popup = window.open(path, "google-oauth", `width=${w},height=${h},left=${left},top=${top}`);
    if (!popup) {
      // Popup blocked → full-page redirect instead of a dead button.
      window.location.href = path;
      return;
    }
    popupRef.current = popup;
  };
  const connectGoogle = () => {
    setGMsg("");
    openPopup("/api/integrations/google/start");
  };
  const connectGoogleHealth = () => {
    setGhMsg("");
    openPopup("/api/integrations/google-health/start");
  };

  // Listen for the popup's completion message + poll for it closing (fallback).
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return; // only trust our own origin
      if (e.data?.source === "google-oauth") {
        if (e.data.status === "connected") {
          router.refresh();
        } else if (e.data.status === "error") {
          // Route the error to the row that actually failed.
          if (e.data.provider === "google-health") setGhMsg("Linking was cancelled or failed. Try again.");
          else setGMsg("Linking was cancelled or failed. Try again.");
        }
      }
    };
    window.addEventListener("message", onMessage);
    const poll = setInterval(() => {
      if (popupRef.current && popupRef.current.closed) {
        popupRef.current = null;
        router.refresh();
      }
    }, 800);
    return () => {
      window.removeEventListener("message", onMessage);
      clearInterval(poll);
    };
  }, [router]);

  return (
    <div style={{ border: `1px solid ${color.line}`, background: color.panel, padding: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
        <span style={{ width: 6, height: 6, background: color.grn, boxShadow: `0 0 8px ${color.grn}` }} />
        <span style={{ font: `700 11px/1 ${mono}`, letterSpacing: ".2em", color: color.grn }}>LINKED APPS</span>
      </div>

      {/* Google Calendar */}
      <div style={{ borderTop: "1px solid rgba(95,175,255,.07)", padding: "12px 0" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
          <span style={{ font: `600 13px/1 ${disp}`, color: color.text }}>Google Calendar</span>
          <span style={{ font: `600 8px/1 ${mono}`, letterSpacing: ".1em", color: gcal ? color.grn : color.faint, border: `1px solid ${(gcal ? color.grn : color.faint)}66`, padding: "2px 6px" }}>{gcal ? "CONNECTED" : "OFF"}</span>
        </div>
        {gcal ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <span style={{ font: `500 10px/1 ${mono}`, color: color.dim }}>{String((gcal.meta as { email?: string }).email ?? "connected")}</span>
            <span style={{ flex: 1 }} />
            <button onClick={doGoogleSync} style={{ background: "rgba(95,208,255,.12)", border: `1px solid ${color.cy}66`, color: color.cy, font: `700 9px/1 ${mono}`, letterSpacing: ".12em", padding: "7px 10px", cursor: "pointer" }}>SYNC WEEK</button>
            <button onClick={() => startTransition(() => disconnectSource("google-calendar"))} style={{ background: "transparent", border: `1px solid ${color.red}55`, color: color.red, font: `700 9px/1 ${mono}`, letterSpacing: ".12em", padding: "7px 10px", cursor: "pointer" }}>DISCONNECT</button>
            {gMsg && <div style={{ width: "100%", font: `500 10px/1.4 ${mono}`, color: color.dim, marginTop: 4 }}>{gMsg}</div>}
          </div>
        ) : (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <span style={{ font: `500 10px/1.4 ${mono}`, color: color.dim }}>Link your Google account to pull today&apos;s events into your schedule.</span>
            <span style={{ flex: 1 }} />
            <button onClick={connectGoogle} style={{ background: "rgba(180,140,255,.12)", border: `1px solid ${color.vi}`, color: color.vi, font: `700 9px/1 ${mono}`, letterSpacing: ".12em", padding: "7px 12px", cursor: "pointer" }}>CONNECT</button>
            {gMsg && <div style={{ width: "100%", font: `500 10px/1.4 ${mono}`, color: color.red }}>{gMsg}</div>}
          </div>
        )}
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

      {/* Google Health */}
      <div style={{ borderTop: "1px solid rgba(95,175,255,.07)", padding: "12px 0" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
          <span style={{ font: `600 13px/1 ${disp}`, color: color.text }}>Google Health</span>
          <span style={{ font: `600 8px/1 ${mono}`, letterSpacing: ".1em", color: ghealth ? color.grn : color.faint, border: `1px solid ${(ghealth ? color.grn : color.faint)}66`, padding: "2px 6px" }}>{ghealth ? "CONNECTED" : "OFF"}</span>
        </div>
        {ghealth ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <span style={{ font: `500 10px/1 ${mono}`, color: color.dim }}>{String((ghealth.meta as { email?: string }).email ?? "connected")}</span>
            <span style={{ flex: 1 }} />
            <button onClick={doGoogleHealthSync} style={{ background: "rgba(95,208,255,.12)", border: `1px solid ${color.cy}66`, color: color.cy, font: `700 9px/1 ${mono}`, letterSpacing: ".12em", padding: "7px 10px", cursor: "pointer" }}>SYNC TODAY</button>
            <button onClick={() => startTransition(() => disconnectSource("google-health"))} style={{ background: "transparent", border: `1px solid ${color.red}55`, color: color.red, font: `700 9px/1 ${mono}`, letterSpacing: ".12em", padding: "7px 10px", cursor: "pointer" }}>DISCONNECT</button>
            {ghMsg && <div style={{ width: "100%", font: `500 10px/1.4 ${mono}`, color: color.dim, marginTop: 4 }}>{ghMsg}</div>}
          </div>
        ) : (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <span style={{ font: `500 10px/1.4 ${mono}`, color: color.dim }}>Sync steps, sleep, calories &amp; macros from Google Health. Link MyFitnessPal inside Google Health for food data; manual entry stays available.</span>
            <span style={{ flex: 1 }} />
            <button onClick={connectGoogleHealth} style={{ background: "rgba(180,140,255,.12)", border: `1px solid ${color.vi}`, color: color.vi, font: `700 9px/1 ${mono}`, letterSpacing: ".12em", padding: "7px 12px", cursor: "pointer" }}>CONNECT</button>
            {ghMsg && <div style={{ width: "100%", font: `500 10px/1.4 ${mono}`, color: color.red }}>{ghMsg}</div>}
          </div>
        )}
      </div>

      {/* Apple Health — Phase 3 (iOS device-only) */}
      <div style={{ borderTop: "1px solid rgba(95,175,255,.07)", padding: "12px 0", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <div>
          <div style={{ font: `600 13px/1 ${disp}`, color: color.text }}>Apple Health</div>
          <div style={{ font: `500 10px/1.4 ${mono}`, color: color.dim, marginTop: 3 }}>Arrives with the iOS app (device-only HealthKit).</div>
        </div>
        <span style={{ flex: 1 }} />
        <span style={{ font: `600 9px/1 ${mono}`, letterSpacing: ".1em", color: color.amber, border: `1px solid ${color.amber}55`, padding: "5px 8px" }}>COMING SOON</span>
      </div>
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
