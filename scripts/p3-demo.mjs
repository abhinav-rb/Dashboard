/**
 * Create (or delete) a confirmed demo user with seeded habits/tasks, for browser
 * verification of the P3 HOME. Not part of the app.
 *   node --env-file=apps/web/.env.local scripts/p3-demo.mjs create
 *   node --env-file=apps/web/.env.local scripts/p3-demo.mjs delete
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
const admin = createClient(url, service, { auth: { persistSession: false } });
const EMAIL = "p3demo@example.test";
const PW = "Demo-password-123!";
const mode = process.argv[2] ?? "create";

async function findUser(email) {
  for (let page = 1; page <= 10; page++) {
    const { data } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    const u = data.users.find((x) => x.email === email);
    if (u) return u;
    if (data.users.length < 200) break;
  }
  return null;
}

const existing = await findUser(EMAIL);
if (existing) await admin.auth.admin.deleteUser(existing.id);
if (mode === "delete") {
  console.log("deleted", EMAIL);
  process.exit(0);
}

const { data, error } = await admin.auth.admin.createUser({ email: EMAIL, password: PW, email_confirm: true });
if (error) throw error;
const uid = data.user.id;

const habits = ["Write once a day", "Draw once a day", "Learn something new", "Read 20 pages", "Meditate 10 minutes"];
await admin.from("habits").insert(habits.map((name, i) => ({ user_id: uid, name, position: i })));
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "UTC" }).format(new Date());
await admin.from("tasks").insert([
  { user_id: uid, date: today, name: "Ship P3 HOME" },
  { user_id: uid, date: today, name: "Review the PRD" },
]);

console.log(`created ${EMAIL} / ${PW} (uid ${uid}) with 5 habits + 2 tasks`);
