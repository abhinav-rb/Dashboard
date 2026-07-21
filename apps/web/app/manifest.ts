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
    icons: [
      { src: "/icon.svg", type: "image/svg+xml", sizes: "any", purpose: "any" },
      { src: "/icon.svg", type: "image/svg+xml", sizes: "any", purpose: "maskable" },
    ],
  };
}
