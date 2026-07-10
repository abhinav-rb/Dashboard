import { ConsoleShell } from "../ConsoleShell";
import { getJournal } from "@/lib/data/journal";
import { WriteConsole } from "./WriteConsole";
import { color } from "@dashboard/ui";

export default async function WritePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date } = await searchParams;
  const data = await getJournal(date);
  return (
    <ConsoleShell active="write">
      {data ? (
        <WriteConsole data={data} />
      ) : (
        <div style={{ border: `1px solid ${color.line}`, background: color.panel, padding: 24, color: color.dim, font: "500 13px/1.6 var(--font-mono)" }}>
          No session.
        </div>
      )}
    </ConsoleShell>
  );
}
