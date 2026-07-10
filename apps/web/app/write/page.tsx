import { ConsoleShell } from "../ConsoleShell";
import { color } from "@dashboard/ui";

export default function WritePage() {
  return (
    <ConsoleShell active="write">
      <div style={{ border: `1px solid ${color.line}`, background: color.panel, padding: 24, font: "500 13px/1.6 var(--font-mono)", color: color.dim }}>
        WRITE — daily journal. Coming in this build.
      </div>
    </ConsoleShell>
  );
}
