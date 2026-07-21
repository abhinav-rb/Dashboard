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
    const params = new URLSearchParams(window.location.search);
    const status = params.get("status") ?? "error";
    const provider = params.get("provider") ?? "";
    const label = provider === "google-health" ? "Google Health" : provider === "google-calendar" ? "Google Calendar" : "Your Google account";

    // Full-page (mobile / no-popup) flow: there's no opener to message — just
    // navigate back to the Account page, where the connected state reflects reality.
    if (!window.opener) {
      window.location.replace(`/account?linked=${provider}&status=${status}`);
      return;
    }

    // Popup flow: notify the opener (origin-pinned) and close.
    try {
      window.opener.postMessage({ source: "google-oauth", status, provider }, window.location.origin);
    } catch {
      /* opener gone — the poller on the Account page will still refresh */
    }
    setMsg(status === "connected" ? `${label} linked. You can close this window.` : `Couldn't link ${label}. You can close this window.`);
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
