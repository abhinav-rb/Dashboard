import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";

export const metadata: Metadata = {
  title: "SynapseOS — Operative Console",
  description:
    "SynapseOS — a tactical HUD console for daily habits, tasks, health, journaling, and a ranked points system.",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Calling headers() opts the app into dynamic rendering, which is what makes Next
  // apply the per-request CSP nonce to its own inline scripts (SECURITY.md §5,
  // CBE-1). Without dynamic rendering, the strict-dynamic CSP would block hydration.
  // NOTE: do NOT set nonce on the font <link> — browsers strip the nonce attribute
  // value, so the server ("<uuid>") and client ("") disagree → hydration mismatch.
  await headers();
  return (
    <html lang="en">
      <head>
        {/*
          Fonts via Google Fonts <link> for now (loads at runtime, so the build
          never needs font-network access). TODO(P5): migrate to next/font for
          self-hosting + zero layout shift.
        */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Rajdhani:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
