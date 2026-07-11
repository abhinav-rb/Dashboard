import { ConsoleShell } from "../ConsoleShell";
import { getAiStatus } from "@/lib/data/ai";
import { AiConsole } from "./AiConsole";

export default async function AiPage() {
  const status = await getAiStatus();
  return (
    <ConsoleShell active="ai">
      <AiConsole status={status} />
    </ConsoleShell>
  );
}
