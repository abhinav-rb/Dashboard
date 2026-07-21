import { ImageResponse } from "next/og";

// iOS home-screen icon (180×180 PNG, generated at build time from the SynapseOS mark).
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#06070c" }}>
        <svg width="150" height="150" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
          <path d="M150 142 H362 V270 L256 372 L150 270 Z" fill="none" stroke="#5fd0ff" strokeWidth="20" strokeLinejoin="round" />
          <line x1="256" y1="256" x2="202" y2="210" stroke="#b48cff" strokeWidth="12" strokeLinecap="round" />
          <line x1="256" y1="256" x2="310" y2="210" stroke="#b48cff" strokeWidth="12" strokeLinecap="round" />
          <line x1="256" y1="256" x2="256" y2="322" stroke="#b48cff" strokeWidth="12" strokeLinecap="round" />
          <circle cx="256" cy="256" r="22" fill="#5fd0ff" />
          <circle cx="202" cy="210" r="10" fill="#b48cff" />
          <circle cx="310" cy="210" r="10" fill="#b48cff" />
          <circle cx="256" cy="322" r="10" fill="#b48cff" />
        </svg>
      </div>
    ),
    size,
  );
}
