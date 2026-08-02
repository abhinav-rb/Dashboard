import type { MetadataRoute } from "next";

// Web app manifest → installable PWA on Android/desktop (Add to Home Screen).
// iOS uses the apple-icon + apple-web-app meta from layout.tsx instead.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SynapseOS — Operative Console",
    short_name: "SynapseOS",
    description: "Daily habits, tasks, health, journaling, and a ranked points system.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#04050a",
    theme_color: "#04050a",
    // SVG for crisp scaling everywhere; PNG fallbacks for launchers that ignore
    // SVG; a dedicated maskable PNG so Android draws a proper adaptive icon
    // (full-bleed plate, mark inside the safe zone) instead of letterboxing.
    icons: [
      { src: "/icon.svg", type: "image/svg+xml", sizes: "any", purpose: "any" },
      { src: "/icons/icon-192.png", type: "image/png", sizes: "192x192", purpose: "any" },
      { src: "/icons/icon-512.png", type: "image/png", sizes: "512x512", purpose: "any" },
      { src: "/icons/icon-512-maskable.png", type: "image/png", sizes: "512x512", purpose: "maskable" },
    ],
  };
}
