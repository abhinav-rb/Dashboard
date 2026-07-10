/**
 * P4 rollover verification (end-to-end) against the LIVE backend + running dev server.
 * Seeds a user with YESTERDAY's completions, calls the real /api/cron/rollover route,
 * and asserts the frozen daily_records + points_ledger + profile updates, idempotency,
 * and auth. Requires the dev server on :3000.
 *
 * Run: node --env-file=apps/web/.env.local scripts/verify-p4.mjs
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
const cron = process.env.CRON_SECRET;
if (!url || !service || !cron) {
  console.error("Missing env (need URL, SERVICE_ROLE_KEY, CRON_SECRET).");
  process.exit(2);
}

const admin = createClient(url, service, { auth: { persistSession: false } });
// Override with ROLLOVER_URL to point at a dev server on any port.
const ROUTE = process.env.ROLLOVER_URL || "http://localhost:3000/api/cron/rollover";
const addDays = (key, n) => {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + n);
  return dt.toISOString().slice(0, 10);
};
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "UTC" }).format(new Date());
const yesterday = addDays(today, -1);

let pass = 0,
  fail = 0;
const check = (n, ok, note = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${n}${note ? `   (${note})` : ""}`);
  ok ? pass++ : fail++;
};

let id;
try {
  const email = `p4-${process.pid}-${Math.floor(performance.now())}@example.test`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: "Test-password-123!", email_confirm: true });
  if (error) throw error;
  id = data.user.id;
  // Make the account "exist" as of yesterday so yesterday is settle-eligible.
  await admin.from("profiles").update({ created_at: `${yesterday}T00:00:00Z` }).eq("id", id);

  const { data: habits } = await admin
    .from("habits")
    .insert([0, 1, 2, 3, 4].map((i) => ({ user_id: id, name: `h${i}`, position: i })))
    .select();
  await admin.from("habit_completions").insert(habits.map((h) => ({ user_id: id, habit_id: h.id, date: yesterday, done: true })));
  await admin.from("tasks").insert([
    { user_id: id, date: yesterday, name: "t1", done: true },
    { user_id: id, date: yesterday, name: "t2", done: true },
  ]);

  // ---- run the real rollover route
  const res = await fetch(ROUTE, { method: "POST", headers: { authorization: `Bearer ${cron}` } });
  const body = await res.json();
  check("rollover route authorized + ok", res.status === 200 && body.ok === true, JSON.stringify(body));

  const { data: dr } = await admin.from("daily_records").select("*").eq("user_id", id).eq("date", yesterday).maybeSingle();
  check("daily_records frozen for yesterday", !!dr);
  check("gate_open = true (5/5 habits)", dr?.gate_open === true);
  check("net_score = 85", Number(dr?.net_score) === 85, `net=${dr?.net_score}`);
  check("rank_delta = 85 (positive streak day 1 ×1.0)", Number(dr?.rank_delta) === 85, `delta=${dr?.rank_delta}`);
  check("pos_streak = 1", dr?.pos_streak === 1, `pos=${dr?.pos_streak}`);

  const { data: led } = await admin.from("points_ledger").select("kind, amount").eq("user_id", id);
  check("points_ledger has a daily_net entry", (led ?? []).some((l) => l.kind === "daily_net"), `${led?.length} rows`);

  const { data: prof } = await admin.from("profiles").select("lifetime_points, pos_streak, best_streak").eq("id", id).single();
  check("profile lifetime_points 3315 → 3400 (+85)", prof?.lifetime_points === 3400, `pts=${prof?.lifetime_points}`);
  check("profile pos_streak = 1, best = 1", prof?.pos_streak === 1 && prof?.best_streak === 1);

  // ---- idempotency: re-run must not double-count
  await (await fetch(ROUTE, { method: "POST", headers: { authorization: `Bearer ${cron}` } })).json();
  const { data: prof2 } = await admin.from("profiles").select("lifetime_points").eq("id", id).single();
  const { data: drAll } = await admin.from("daily_records").select("date").eq("user_id", id);
  check("idempotent: lifetime unchanged on re-run", prof2?.lifetime_points === 3400, `pts=${prof2?.lifetime_points}`);
  check("idempotent: still exactly one daily_record", (drAll ?? []).length === 1, `count=${drAll?.length}`);

  // ---- auth: no secret → 401
  const resU = await fetch(ROUTE, { method: "POST" });
  check("unauthorized without secret → 401", resU.status === 401, `status=${resU.status}`);
} catch (e) {
  console.error("ERROR:", e?.message ?? e);
  fail++;
} finally {
  if (id) await admin.auth.admin.deleteUser(id).catch(() => {});
}

console.log(`\n${fail === 0 ? "✅ P4 ROLLOVER VERIFIED —" : "❌"} ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
