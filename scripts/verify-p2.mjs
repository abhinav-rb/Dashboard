/**
 * Comprehensive P2 verification against the LIVE Supabase project.
 * Run: node --env-file=apps/web/.env.local scripts/verify-p2.mjs
 *
 * Covers: schema presence, RLS cross-tenant isolation, WITH CHECK (user_id spoof),
 * server-authoritative tables, migration 0003 column hardening (encrypted columns
 * hidden, points columns unwritable), the habit-cap trigger, and an empirical probe
 * of the known §9b cross-tenant-FK finding (reported as INFO, not pass/fail).
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !anon || !service) {
  console.error("Missing env — run: node --env-file=apps/web/.env.local scripts/verify-p2.mjs");
  process.exit(2);
}

const admin = createClient(url, service, { auth: { persistSession: false } });
const PW = "Test-password-123!";
const ids = [];
let pass = 0,
  fail = 0;
const info = [];

function check(name, ok, note = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${note ? `   (${note})` : ""}`);
  ok ? pass++ : fail++;
}

async function makeUser(tag) {
  const email = `p2-${tag}-${process.pid}-${Math.floor(performance.now())}@example.test`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: PW, email_confirm: true });
  if (error) throw error;
  ids.push(data.user.id);
  const client = createClient(url, anon, { auth: { persistSession: false } });
  const { error: e2 } = await client.auth.signInWithPassword({ email, password: PW });
  if (e2) throw e2;
  return { id: data.user.id, client };
}

try {
  // A. Schema present
  const spec = await (await fetch(`${url}/rest/v1/`, { headers: { apikey: service, Authorization: `Bearer ${service}` } })).json();
  const defs = Object.keys(spec.definitions || {});
  const want = ["profiles","goals","habits","habit_completions","tasks","schedule_items","health_metrics","journal_entries","daily_records","points_ledger","connected_sources","ai_credentials","assistant_interactions"];
  check("schema: all 13 tables present", want.every((w) => defs.includes(w)), `${want.filter((w) => defs.includes(w)).length}/13`);

  const a = await makeUser("a");
  const b = await makeUser("b");

  // B. RLS isolation
  const { data: habitA, error: insErr } = await a.client.from("habits").insert({ user_id: a.id, name: "A habit" }).select().single();
  check("A can insert its own habit", !insErr && !!habitA, insErr?.message);
  const { data: bRead } = await b.client.from("habits").select("*").eq("id", habitA?.id ?? "");
  check("B cannot READ A's habit", (bRead?.length ?? 0) === 0);
  const { data: bUpd } = await b.client.from("habits").update({ name: "hacked" }).eq("id", habitA?.id ?? "").select();
  check("B cannot UPDATE A's habit", (bUpd?.length ?? 0) === 0);
  const { error: spoof } = await b.client.from("habits").insert({ user_id: a.id, name: "spoof" });
  check("B cannot INSERT a row owned by A (WITH CHECK)", !!spoof, spoof ? "rejected" : "ALLOWED");

  // C. Server-authoritative tables
  const { error: dr } = await a.client.from("daily_records").insert({ user_id: a.id, date: "2026-07-07" });
  check("client cannot write daily_records", !!dr);
  const { error: pl } = await a.client.from("points_ledger").insert({ user_id: a.id, date: "2026-07-07", kind: "daily_net", amount: 1 });
  check("client cannot write points_ledger", !!pl);

  // D. Migration 0003 column hardening
  await admin.from("ai_credentials").insert({ user_id: a.id, provider: "anthropic", model: "claude", api_key_enc: "SECRET" });
  const { data: aiRows, error: aiErr } = await a.client.from("ai_credentials").select("*").eq("user_id", a.id);
  const aiRow = aiRows?.[0] ?? {};
  check("ai_credentials.api_key_enc hidden from client", !!aiRows?.length && !("api_key_enc" in aiRow), aiErr ? `select err: ${aiErr.message}` : Object.keys(aiRow).join(","));

  await admin.from("connected_sources").insert({ user_id: a.id, provider: "google-calendar", access_token_enc: "TOK", refresh_token_enc: "R" });
  const { data: csRows } = await a.client.from("connected_sources").select("*").eq("user_id", a.id);
  const csRow = csRows?.[0] ?? {};
  check("connected_sources token columns hidden from client", !!csRows?.length && !("access_token_enc" in csRow) && !("refresh_token_enc" in csRow), Object.keys(csRow).join(","));

  const { error: lpErr } = await a.client.from("profiles").update({ lifetime_points: 999999 }).eq("id", a.id);
  const { data: prof } = await admin.from("profiles").select("lifetime_points").eq("id", a.id).single();
  check("client cannot write profiles.lifetime_points", !!lpErr || prof?.lifetime_points !== 999999, `err=${!!lpErr}, pts=${prof?.lifetime_points}`);
  const { error: dnErr } = await a.client.from("profiles").update({ display_name: "Verified" }).eq("id", a.id);
  check("client CAN write profiles.display_name (allowed column)", !dnErr, dnErr?.message);

  // E. Habit-cap trigger
  const c = await makeUser("c");
  let capOk = true, capNote = "";
  for (let i = 1; i <= 5; i++) {
    const { error } = await c.client.from("habits").insert({ user_id: c.id, name: `h${i}` });
    if (error) { capOk = false; capNote = `failed at ${i}: ${error.message}`; break; }
  }
  const { error: sixth } = await c.client.from("habits").insert({ user_id: c.id, name: "h6" });
  check("habit cap: 5 active allowed, 6th rejected", capOk && !!sixth, capNote || `6th rejected=${!!sixth}`);

  // F. Known §9b probe: cross-tenant FK (INFO, not pass/fail)
  const { data: goalA } = await a.client.from("goals").insert({ user_id: a.id, title: "A goal" }).select().single();
  const { error: xfk } = await b.client.from("tasks").insert({ user_id: b.id, date: "2026-07-07", name: "B task", goal_id: goalA?.id });
  info.push(`cross-tenant goal_id reference by B → ${xfk ? "blocked ✓" : "ALLOWED — confirms §9b HIGH finding (fix in hardening batch)"}`);
} catch (e) {
  console.error("ERROR:", e?.message ?? e);
  fail++;
} finally {
  for (const id of ids) await admin.auth.admin.deleteUser(id).catch(() => {});
}

console.log("\n--- INFO (known items) ---");
for (const line of info) console.log("•", line);
console.log(`\n${fail === 0 ? "✅ P2 VERIFIED —" : "❌"} ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
