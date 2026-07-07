/**
 * Second-user RLS isolation test (P2 verification).
 *
 * Proves cross-tenant isolation on a LIVE Supabase project: creates two throwaway
 * users, then asserts user B cannot read/write user A's rows, that user_id spoofing
 * on insert is rejected (WITH CHECK), and that the server-authoritative tables
 * (daily_records, points_ledger) are not client-writable (migration 0003).
 *
 * Run (from repo root), after applying migrations + filling apps/web/.env.local:
 *   node --env-file=apps/web/.env.local scripts/rls-isolation.mjs
 *
 * Requires: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
 *           SUPABASE_SERVICE_ROLE_KEY.
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !anon || !service) {
  console.error("Missing env. Need NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.");
  console.error("Run: node --env-file=apps/web/.env.local scripts/rls-isolation.mjs");
  process.exit(2);
}

const admin = createClient(url, service, { auth: { persistSession: false } });
const PASSWORD = "Test-password-123!";
let failures = 0;
const ids = [];

function check(name, ok) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
  if (!ok) failures++;
}

async function makeUser(tag) {
  const email = `rls-${tag}-${process.pid}-${Math.floor(performance.now())}@example.test`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
  });
  if (error) throw error;
  ids.push(data.user.id);
  const client = createClient(url, anon, { auth: { persistSession: false } });
  const { error: signInErr } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (signInErr) throw signInErr;
  return { id: data.user.id, client };
}

try {
  const a = await makeUser("a");
  const b = await makeUser("b");

  const { data: habitA, error: insErr } = await a.client
    .from("habits")
    .insert({ user_id: a.id, name: "A private habit" })
    .select()
    .single();
  check("A can insert its own habit", !insErr && !!habitA);

  const { data: bReads } = await b.client.from("habits").select("*").eq("id", habitA?.id ?? "");
  check("B cannot READ A's habit (RLS select)", (bReads?.length ?? 0) === 0);

  const { data: bUpdates } = await b.client
    .from("habits")
    .update({ name: "hacked" })
    .eq("id", habitA?.id ?? "")
    .select();
  check("B cannot UPDATE A's habit (RLS update)", (bUpdates?.length ?? 0) === 0);

  const { error: spoofErr } = await b.client
    .from("habits")
    .insert({ user_id: a.id, name: "spoofed ownership" });
  check("B cannot INSERT a row owned by A (WITH CHECK)", !!spoofErr);

  const { error: drErr } = await a.client
    .from("daily_records")
    .insert({ user_id: a.id, date: "2026-07-07" });
  check("client cannot write daily_records (server-authoritative)", !!drErr);

  const { error: plErr } = await a.client
    .from("points_ledger")
    .insert({ user_id: a.id, date: "2026-07-07", kind: "daily_net", amount: 999999 });
  check("client cannot write points_ledger (server-authoritative)", !!plErr);
} catch (e) {
  console.error("ERROR during test:", e.message ?? e);
  failures++;
} finally {
  for (const id of ids) await admin.auth.admin.deleteUser(id).catch(() => {});
}

console.log(failures === 0 ? "\n✅ ALL RLS ISOLATION CHECKS PASSED" : `\n❌ ${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
