import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Rajdhani, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { NavProgressProvider } from "./NavProgress";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

// Self-hosted at build time (next/font) so the HUD fonts ALWAYS render — no
// runtime dependency on the Google Fonts CDN (which was intermittently failing
// to serve Rajdhani, dropping the display font back to a system fallback).
// Weights per the design handoff. Exposed as CSS vars consumed by globals.css.
const rajdhani = Rajdhani({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-rajdhani",
  display: "swap",
});
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "SynapseOS — Operative Console",
  description:
    "SynapseOS — a tactical HUD console for daily habits, tasks, health, journaling, and a ranked points system.",
  applicationName: "SynapseOS",
  manifest: "/manifest.webmanifest",
  // A private, auth-gated app — keep it out of search indexes.
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "SynapseOS" },
};

// theme-color tints mobile browser chrome to the HUD dark; viewport-fit lets the
// layout use env(safe-area-inset-*) on notched devices when installed.
export const viewport: Viewport = {
  themeColor: "#04050a",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Calling headers() opts the app into dynamic rendering, which is what makes Next
  // apply the per-request CSP nonce to its own inline scripts (SECURITY.md §5,
  // CBE-1). Without dynamic rendering, the strict-dynamic CSP would block hydration.
  await headers();
  return (
    <html lang="en" className={`${rajdhani.variable} ${jetbrainsMono.variable}`}>
      <body>
        <NavProgressProvider>{children}</NavProgressProvider>
      </body>
    </html>
  );
}
