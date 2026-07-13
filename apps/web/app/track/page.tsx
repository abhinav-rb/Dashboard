import { ConsoleShell } from "../ConsoleShell";
import { getTrack } from "@/lib/data/track";
import { TrackView } from "./TrackView";
import { color } from "@dashboard/ui";

const mono = "var(--font-mono)";

export default async function TrackPage() {
  const data = await getTrack();
  return (
    <ConsoleShell active="track">
      {!data ? (
        <div style={{ border: `1px solid ${color.line}`, background: color.panel, padding: 24, color: color.dim, font: `500 13px/1.6 ${mono}` }}>No session.</div>
      ) : (
        <TrackView data={data} />
      )}
    </ConsoleShell>
  );
}
