"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { color } from "@dashboard/ui";

/**
 * Top loading bar for tab-to-tab navigation. App Router route changes are
 * server-driven and can take a beat (data fetching), so a click should give
 * immediate feedback. The bar starts when a tab is clicked and completes when
 * the pathname settles — a determinate CSS "trickle" toward 90%, then a quick
 * fill to 100%. Lives in the root layout, so it works in the browser and in the
 * desktop (Tauri) / Android (Capacitor) shells, which all load this web app.
 *
 * Feedback only (aria-hidden). Uses CSS transitions for easing — no JS animation
 * loop, no dependency.
 */
type NavProgressValue = { start: () => void };
const NavProgressContext = createContext<NavProgressValue>({ start: () => {} });
export function useNavProgress() {
  return useContext(NavProgressContext);
}

const CY = color.cy;

export function NavProgressProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [width, setWidth] = useState(0); // 0..100
  const [shown, setShown] = useState(false); // opacity gate
  const inflight = useRef(false);
  const rafs = useRef<number[]>([]);
  const timers = useRef<number[]>([]);

  const clearAll = useCallback(() => {
    rafs.current.forEach(cancelAnimationFrame);
    timers.current.forEach(clearTimeout);
    rafs.current = [];
    timers.current = [];
  }, []);

  const finish = useCallback(() => {
    clearAll();
    inflight.current = false;
    setWidth(100); // quick fill (fast transition kicks in at 100)
    timers.current.push(window.setTimeout(() => setShown(false), 220));
    timers.current.push(window.setTimeout(() => setWidth(0), 460)); // reset while hidden
  }, [clearAll]);

  const start = useCallback(() => {
    clearAll();
    inflight.current = true;
    setShown(true);
    setWidth(0);
    // Kick to 90% on the next frame so the long ease-out animates from 0 rather
    // than jumping. Two rAFs to be sure the width:0 paint lands first.
    rafs.current.push(
      requestAnimationFrame(() => {
        rafs.current.push(requestAnimationFrame(() => setWidth(90)));
      }),
    );
    // Failsafe: never leave a stuck bar if a navigation is cancelled.
    timers.current.push(window.setTimeout(finish, 12000));
  }, [clearAll, finish]);

  // Route settled → complete. Skip the initial mount (nothing was started).
  useEffect(() => {
    if (inflight.current) finish();
  }, [pathname, finish]);

  useEffect(() => clearAll, [clearAll]);

  const value = useMemo(() => ({ start }), [start]);

  return (
    <NavProgressContext.Provider value={value}>
      {children}
      <div
        aria-hidden
        style={{
          position: "fixed",
          top: "env(safe-area-inset-top, 0px)",
          left: 0,
          right: 0,
          height: 3,
          zIndex: 9999,
          pointerEvents: "none",
          opacity: shown ? 1 : 0,
          transition: "opacity 200ms ease",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${width}%`,
            background: `linear-gradient(90deg, rgba(95,208,255,0) 0%, rgba(95,208,255,.55) 55%, ${CY} 100%)`,
            boxShadow: `0 0 10px ${CY}, 0 0 4px ${CY}`,
            // Long decelerating trickle to 90%; snappy fill once we hit 100%.
            transition: width >= 100 ? "width 200ms ease-out" : "width 9s cubic-bezier(0.1, 0.9, 0.2, 1)",
          }}
        />
      </div>
    </NavProgressContext.Provider>
  );
}
