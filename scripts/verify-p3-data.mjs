/**
 * P3 data-layer verification against the LIVE Supabase project.
 * Exercises the same Supabase operations the Action Layer performs (as the
 * RLS-scoped user) and proves the habits/tasks → completions → reload path
 * persists correctly. (Score math itself is covered by the engine's 32 unit tests;
 * here we sanity-check the derivation on real persisted data.)
 *
 * Run: node --env-file=apps/web/.env.local scripts/verify-p3-data.mjs
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !anon || !service) {
  console.error("Missing env — run: node --env-file=apps/web/.env.local scripts/verify-p3-data.mjs");
  process.exit(2);
}

const admin = createClient(url, service, { auth: { persistSession: false } });
const PW = "Test-password-123!";
const ids = [];
let pass = 0,
  fail = 0;
const check = (n, ok, note = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${n}${note ? `   (${note})` : ""}`);
  ok ? pass++ : fail++;
};
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "UTC" }).format(new Date());

async function makeUser() {
  const email = `p3-${process.pid}-${Math.floor(performance.now())}@example.test`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: PW, email_confirm: true });
  if (error) throw error;
  ids.push(data.user.id);
  const client = createClient(url, anon, { auth: { persistSession: false } });
  const { error: e2 } = await client.auth.signInWithPassword({ email, password: PW });
  if (e2) throw e2;
  return { id: data.user.id, client };
}

try {
  const u = await makeUser();

  // Seed 5 habits + 2 tasks as the user (what addHabit/addTask do).
  for (let i = 0; i < 5; i++) {
    await u.client.from("habits").insert({ user_id: u.id, name: `Habit ${i}`, position: i });
  }
  await u.client.from("tasks").insert([
    { user_id: u.id, date: today, name: "Task A" },
    { user_id: u.id, date: today, name: "Task B" },
  ]);

  const { data: habitRows } = await u.client
    .from("habits")
    .select("id, name")
    .eq("active", true)
    .order("position");
  check("5 habits persisted & readable by owner", (habitRows?.length ?? 0) === 5, `${habitRows?.length}`);

  // Toggle 3 habits done (what toggleHabit does), and 1 task done.
  for (const h of (habitRows ?? []).slice(0, 3)) {
    await u.client.from("habit_completions").insert({ user_id: u.id, habit_id: h.id, date: today, done: true });
  }
  const { data: taskRows } = await u.client.from("tasks").select("id").eq("date", today);
  await u.client.from("tasks").update({ done: true }).eq("id", taskRows[0].id);

  // Reload exactly like getHomeData does, then derive the score inputs.
  const { data: comps } = await u.client.from("habit_completions").select("habit_id, done").eq("date", today);
  const { data: habits2 } = await u.client.from("habits").select("id").eq("active", true);
  const { data: tasks2 } = await u.client.from("tasks").select("id, done").eq("date", today);
  const doneHabits = (habits2 ?? []).filter((h) => comps?.find((c) => c.habit_id === h.id)?.done).length;
  const doneTasks = (tasks2 ?? []).filter((t) => t.done).length;

  check("3/5 habit completions persisted & merged on reload", doneHabits === 3, `${doneHabits}/5`);
  check("1/2 task completion persisted", doneTasks === 1, `${doneTasks}/2`);

  // Score-derivation sanity (mirrors engine §6; full coverage in engine unit tests):
  const hPts = doneHabits * 20;
  const net = hPts - 100; // gate closed (3 < 5) → no task points
  check("derivation: 3 done → habit offset 60, gate closed, net -40", hPts === 60 && doneHabits < 5 && net === -40, `net=${net}`);
} catch (e) {
  console.error("ERROR:", e?.message ?? e);
  fail++;
} finally {
  for (const id of ids) await admin.auth.admin.deleteUser(id).catch(() => {});
}

console.log(`\n${fail === 0 ? "✅ P3 DATA LAYER VERIFIED —" : "❌"} ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
