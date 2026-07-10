import { ConsoleShell } from "../ConsoleShell";
import { color } from "@dashboard/ui";

export default function AiPage() {
  return (
    <ConsoleShell active="ai">
      <div style={{ border: `1px solid ${color.line}`, background: color.panel, padding: 24, font: "500 13px/1.6 var(--font-mono)", color: color.dim }}>
        AI — bring-your-own-key assistant. Coming in this build.
      </div>
    </ConsoleShell>
  );
}
