import { ConsoleShell } from "../ConsoleShell";
import { getHealth } from "@/lib/data/health";
import { HealthConsole } from "./HealthConsole";
import { color } from "@dashboard/ui";

export default async function HealthPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date } = await searchParams;
  const data = await getHealth(date);
  return (
    <ConsoleShell active="health">
      {data ? (
        <HealthConsole key={data.date} data={data} />
      ) : (
        <div style={{ border: `1px solid ${color.line}`, background: color.panel, padding: 24, color: color.dim, font: "500 13px/1.6 var(--font-mono)" }}>
          No session.
        </div>
      )}
    </ConsoleShell>
  );
}
