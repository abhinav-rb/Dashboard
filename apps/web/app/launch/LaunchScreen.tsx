"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { color } from "@dashboard/ui";
import { useNavProgress } from "../NavProgress";

const mono = "var(--font-mono)";
const disp = "var(--font-display)";

/** Existing-user landing: minimal HUD boot-in, then ENTER → dashboard. */
export function LaunchScreen() {
  const router = useRouter();
  const { start } = useNavProgress();
  const [reduced, setReduced] = useState(false);
  const [exiting, setExiting] = useState(false);
  const enterBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  // Prefetch the dashboard so ENTER is instant, and focus it so Enter/Space launch.
  useEffect(() => {
    router.prefetch("/");
    const t = window.setTimeout(() => enterBtn.current?.focus(), reduced ? 0 : 1500);
    return () => clearTimeout(t);
  }, [router, reduced]);

  const launch = useCallback(() => {
    if (exiting) return;
    setExiting(true);
    start(); // top loading bar for the dashboard fetch
    window.setTimeout(() => router.push("/"), reduced ? 0 : 460);
  }, [exiting, reduced, start, router]);

  // anim(...) returns the CSS animation unless reduced-motion is on, in which
  // case elements simply render in their composed (visible) state.
  const anim = (v: string) => (reduced ? undefined : v);

  return (
    <main
      style={{
        position: "fixed",
        inset: 0,
        overflow: "hidden",
        background: color.bg,
        display: "grid",
        placeItems: "center",
        padding: "max(24px, env(safe-area-inset-top)) 24px max(24px, env(safe-area-inset-bottom))",
        backgroundImage:
          "linear-gradient(rgba(95,175,255,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(95,175,255,.045) 1px,transparent 1px)",
        backgroundSize: "46px 46px, 46px 46px",
      }}
    >
      {/* radial bloom behind the mark */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          width: "min(80vw, 560px)",
          height: "min(80vw, 560px)",
          background: "radial-gradient(circle, rgba(95,208,255,.14), rgba(95,208,255,0) 62%)",
          filter: "blur(4px)",
          animation: anim("launch-bloom 1400ms ease forwards"),
        }}
      />
      {/* scanline sweep */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          height: 2,
          background: "linear-gradient(90deg, transparent, rgba(95,208,255,.5), transparent)",
          opacity: reduced ? 0 : undefined,
          animation: anim("launch-scan 4s cubic-bezier(.4,0,.2,1) .3s infinite"),
        }}
      />
      {/* corner viewfinder brackets */}
      {([
        [0, 0],
        [0, 1],
        [1, 0],
        [1, 1],
      ] as const).map(([r, c], i) => (
        <span
          key={i}
          aria-hidden
          style={{
            position: "absolute",
            top: r ? "auto" : "clamp(14px,3vw,34px)",
            bottom: r ? "clamp(14px,3vw,34px)" : "auto",
            left: c ? "auto" : "clamp(14px,3vw,34px)",
            right: c ? "clamp(14px,3vw,34px)" : "auto",
            width: 26,
            height: 26,
            borderTop: r ? "none" : `2px solid ${color.line}`,
            borderBottom: r ? `2px solid ${color.line}` : "none",
            borderLeft: c ? "none" : `2px solid ${color.line}`,
            borderRight: c ? `2px solid ${color.line}` : "none",
            animation: anim(`launch-rise 700ms ease ${250 + i * 80}ms both`),
          }}
        />
      ))}

      {/* engage flash overlay */}
      {exiting && !reduced && (
        <div
          aria-hidden
          style={{ position: "absolute", inset: 0, background: color.cy, mixBlendMode: "screen", animation: "launch-flash 460ms ease forwards" }}
        />
      )}

      <div
        style={{
          position: "relative",
          zIndex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          animation: exiting && !reduced ? "launch-warp 460ms cubic-bezier(.5,0,.75,0) forwards" : undefined,
        }}
      >
        {/* logo — SynapseOS mark */}
        <svg width="120" height="120" viewBox="0 0 512 512" aria-label="SynapseOS" style={{ filter: `drop-shadow(0 0 14px ${color.cy}80)` }}>
          <path
            d="M150 142 H362 V270 L256 372 L150 270 Z"
            fill="none"
            stroke={color.cy}
            strokeWidth="20"
            strokeLinejoin="round"
            pathLength={1}
            style={{ strokeDasharray: 1, strokeDashoffset: reduced ? 0 : 1, animation: anim("launch-draw 1100ms ease .2s forwards") }}
          />
          <g style={{ opacity: reduced ? 1 : 0, animation: anim("launch-bloom 700ms ease .95s forwards") }}>
            <g stroke={color.vi} strokeWidth="12" strokeLinecap="round">
              <line x1="256" y1="256" x2="202" y2="210" />
              <line x1="256" y1="256" x2="310" y2="210" />
              <line x1="256" y1="256" x2="256" y2="322" />
            </g>
            <circle cx="256" cy="256" r="22" fill={color.cy} />
            <circle cx="202" cy="210" r="10" fill={color.vi} />
            <circle cx="310" cy="210" r="10" fill={color.vi} />
            <circle cx="256" cy="322" r="10" fill={color.vi} />
          </g>
        </svg>

        {/* name */}
        <h1
          style={{
            // Longhand, not the `font` shorthand: a clamp() (with its commas) in
            // the shorthand is rejected by the CSSOM and silently drops to 16px.
            fontFamily: disp,
            fontWeight: 700,
            fontSize: "clamp(32px, 7vw, 54px)",
            lineHeight: 1,
            color: color.text,
            margin: "28px 0 0",
            letterSpacing: ".16em",
            animation: anim("launch-title 900ms ease .55s both"),
          }}
        >
          SYNAPSE&nbsp;OS
        </h1>
        {/* subtitle */}
        <div
          style={{
            font: `500 12px/1 ${mono}`,
            letterSpacing: ".44em",
            color: color.dim,
            marginTop: 14,
            paddingLeft: ".44em",
            animation: anim("launch-rise 700ms ease .85s both"),
          }}
        >
          OPERATIVE&nbsp;CONSOLE
        </div>

        {/* ENTER — glitched bar */}
        <button
          ref={enterBtn}
          onClick={launch}
          aria-label="Enter — go to your dashboard"
          className="launch-enter"
          data-text="ENTER"
          style={{
            marginTop: 48,
            minWidth: 244,
            padding: "16px 34px",
            display: "grid",
            placeItems: "center",
            border: `1px solid ${color.cy}`,
            background: "rgba(95,208,255,.06)",
            color: color.text,
            cursor: "pointer",
            font: `700 16px/1 ${mono}`,
            letterSpacing: ".55em",
            textIndent: ".55em", // offset trailing letter-spacing → optically centered
            boxShadow: "0 0 20px rgba(95,208,255,.2), inset 0 0 14px rgba(95,208,255,.06)",
            animation: anim("launch-rise 600ms ease 1.15s both"),
            transition: "background 160ms ease, box-shadow 160ms ease",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = "rgba(180,140,255,.14)";
            e.currentTarget.style.boxShadow = "0 0 28px rgba(95,208,255,.4), inset 0 0 16px rgba(180,140,255,.12)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = "rgba(95,208,255,.06)";
            e.currentTarget.style.boxShadow = "0 0 20px rgba(95,208,255,.2), inset 0 0 14px rgba(95,208,255,.06)";
          }}
        >
          <span className="enter-label">ENTER</span>
        </button>
      </div>
    </main>
  );
}
