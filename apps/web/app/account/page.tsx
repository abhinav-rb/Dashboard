import { createClient } from "@/lib/supabase/server";
import { ConsoleShell } from "../ConsoleShell";
import { AccountConsole } from "./AccountConsole";
import { LinkedApps } from "./LinkedApps";
import { getSources } from "@/lib/data/integrations";

export default async function AccountPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const [{ data: habits }, { data: profile }, sources] = await Promise.all([
    supabase.from("habits").select("id, name").eq("active", true).order("position"),
    supabase
      .from("profiles")
      .select("lifetime_points, pos_streak, best_streak")
      .eq("id", user?.id ?? "")
      .maybeSingle(),
    getSources(),
  ]);

  return (
    <ConsoleShell active="account">
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <LinkedApps sources={sources} />
        <AccountConsole
          habits={habits ?? []}
          lifetimePoints={profile?.lifetime_points ?? 3315}
          posStreak={profile?.pos_streak ?? 0}
          bestStreak={profile?.best_streak ?? 0}
        />
      </div>
    </ConsoleShell>
  );
}
