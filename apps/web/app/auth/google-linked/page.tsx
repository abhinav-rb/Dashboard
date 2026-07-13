"use client";

import { useEffect, useState } from "react";

/**
 * Tiny self-closing page the Google OAuth popup lands on. Notifies the opener
 * (same-origin postMessage) so the Account page can refresh, then closes. Lives
 * under /auth/* so middleware serves it without a login redirect; runs from the
 * client bundle so the nonce CSP isn't an issue (no inline script).
 */
export default function GoogleLinked() {
  const [msg, setMsg] = useState("Finishing…");

  useEffect(() => {
    const status = new URLSearchParams(window.location.search).get("status") ?? "error";
    try {
      window.opener?.postMessage({ source: "google-oauth", status }, window.location.origin);
    } catch {
      /* opener gone — the poller on the Account page will still refresh */
    }
    setMsg(
      status === "connected"
        ? "Google Calendar linked. You can close this window."
        : "Couldn't link Google Calendar. You can close this window.",
    );
    const t = setTimeout(() => {
      try {
        window.close();
      } catch {
        /* close may be blocked; the message above tells the user */
      }
    }, 500);
    return () => clearTimeout(t);
  }, []);

  return (
    <div style={{ fontFamily: "monospace", padding: 24, color: "#a9c7e6", background: "#04060c", minHeight: "100vh" }}>
      {msg}
    </div>
  );
}
