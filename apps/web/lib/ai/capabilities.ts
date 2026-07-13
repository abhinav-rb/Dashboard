// SERVER-ONLY. Grounds the four quick-action prompts in the user's real data.
// READ-ONLY: these builders only fetch the user's own rows (RLS-scoped) and
// format them into prompt context — the assistant never writes anything.
import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getHomeData, todayKey } from "@/lib/data/home";
import { getTrack } from "@/lib/data/track";

export type Capability = "plan-day" | "summarize-week" | "where-slipping" | "appraise-goal";

export const BASE_SYSTEM =
  "You are the assistant inside Daily Dashboard, a gamified productivity console where " +
  "completing habits and tasks earns rank points. You help the user reflect on and plan " +
  "their habits, tasks, schedule, health, and rank progress. You are STRICTLY READ-ONLY: " +
  "you cannot change their data, toggle habits, connect apps, or take any action — you only " +
  "advise. Never claim to have done something. Be concise, concrete, and encouraging, and " +
  "ground every observation in the data provided. Respond in plain text.";

export interface CapabilityResult {
  /** Extra context appended to the system prompt (the user's real data). */
  context?: string;
  /** If set, skip the model call entirely and return this text verbatim. */
  shortCircuit?: string;
}

const fmtTime = (min: number): string => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

const addDays = (key: string, n: number): string => {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d!));
  dt.setUTCDate(dt.getUTCDate() + n);
  return dt.toISOString().slice(0, 10);
};

export async function buildCapability(action: Capability): Promise<CapabilityResult> {
  switch (action) {
    case "plan-day": {
      const h = await getHomeData();
      if (!h) return {};
      const habits = h.habits.length ? h.habits.map((x) => `- [${x.done ? "x" : " "}] ${x.name}`).join("\n") : "(no habits)";
      const tasks = h.tasks.length ? h.tasks.map((t) => `- [${t.done ? "x" : " "}] ${t.name}${t.tag ? ` (${t.tag})` : ""}`).join("\n") : "(none)";
      const schedule = h.schedule.length ? h.schedule.map((s) => `- ${fmtTime(s.start)}–${fmtTime(s.end)} ${s.title}`).join("\n") : "(nothing scheduled)";
      return {
        context:
          `TODAY (${h.date}) — the user's current data:\n` +
          `Habits:\n${habits}\n\nTasks:\n${tasks}\n\nSchedule:\n${schedule}\n\n` +
          `Day progress: ${h.progress}%. Current streak: ${h.streak.posStreakPrev}d.`,
      };
    }

    case "where-slipping": {
      const t = await getTrack();
      if (!t) return {};
      const rows = t.habits.length
        ? t.habits.map((x) => `- ${x.name}: ${x.consistency}% consistency over 30d, current streak ${x.streak}d`).join("\n")
        : "(no active habits)";
      return {
        context:
          `HABIT CONSISTENCY (last 30 days):\n${rows}\n\n` +
          `Average daily completion: ${t.stats.avgCompletion}% over ${t.stats.daysLogged} logged days. ` +
          `Current streak: ${t.stats.currentStreak}d, best: ${t.stats.bestStreak}d.`,
      };
    }

    case "summarize-week": {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return {};
      const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", user.id).single();
      const today = todayKey(profile?.timezone ?? "UTC");
      const start = addDays(today, -6);
      const [{ data: recs }, { data: journ }] = await Promise.all([
        supabase
          .from("daily_records")
          .select("date, rank_delta, habits_done, habits_planned, tasks_done, tasks_planned, gate_open")
          .gte("date", start)
          .lte("date", today)
          .order("date"),
        supabase.from("journal_entries").select("date, title").gte("date", start).lte("date", today).order("date"),
      ]);
      if (!recs || recs.length === 0) {
        return { context: `WEEK (${start} → ${today}): no settled days yet — the nightly rollover hasn't recorded this week's history.` };
      }
      const days = recs
        .map(
          (r) =>
            `- ${r.date}: habits ${r.habits_done}/${r.habits_planned}, tasks ${r.tasks_done}/${r.tasks_planned}, ` +
            `gate ${r.gate_open ? "open" : "closed"}, rank ${r.rank_delta >= 0 ? "+" : ""}${Math.round(r.rank_delta)}`,
        )
        .join("\n");
      const entries = journ && journ.length ? journ.map((j) => `- ${j.date}: "${j.title}"`).join("\n") : "(no journal entries)";
      return { context: `WEEK (${start} → ${today}) — settled daily records:\n${days}\n\nJournal entries this week:\n${entries}` };
    }

    case "appraise-goal": {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return {};
      const { count } = await supabase.from("goals").select("id", { count: "exact", head: true }).eq("user_id", user.id);
      if (!count) {
        return {
          shortCircuit:
            "You don't have any goals set up yet, so there's nothing to appraise. " +
            "Goal tracking (and points for hitting milestones) is coming in a later update — " +
            "for now, focus on your daily habits and tasks to build rank.",
        };
      }
      const { data: goals } = await supabase.from("goals").select("title, description, status").eq("user_id", user.id).limit(20);
      const list = (goals ?? []).map((g) => `- ${g.title} [${g.status}]${g.description ? `: ${g.description}` : ""}`).join("\n");
      return { context: `THE USER'S GOALS:\n${list}\n\nAppraise progress and suggest the next concrete step for each.` };
    }
  }
}
