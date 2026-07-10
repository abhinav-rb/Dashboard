import { ConsoleShell } from "../ConsoleShell";
import { color } from "@dashboard/ui";

export default function TrackPage() {
  return (
    <ConsoleShell active="track">
      <div style={{ border: `1px solid ${color.line}`, background: color.panel, padding: 24, font: "500 13px/1.6 var(--font-mono)", color: color.dim }}>
        TRACK — 30-day completion heatmap + trends. Coming in this build.
      </div>
    </ConsoleShell>
  );
}
