import { ConsoleShell } from "../ConsoleShell";
import { color } from "@dashboard/ui";

export default function HealthPage() {
  return (
    <ConsoleShell active="health">
      <div style={{ border: `1px solid ${color.line}`, background: color.panel, padding: 24, font: "500 13px/1.6 var(--font-mono)", color: color.dim }}>
        HEALTH — daily metrics vs targets. Coming in this build.
      </div>
    </ConsoleShell>
  );
}
