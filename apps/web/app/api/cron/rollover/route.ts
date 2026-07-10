import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { settleDueDays } from "@/lib/rollover/settle";

/**
 * Nightly rollover endpoint (P4). Settles every user's finished days.
 * Auth: requires `Authorization: Bearer ${CRON_SECRET}` — Vercel Cron sets this
 * automatically when CRON_SECRET is configured. Runs server-side only; the
 * middleware exempts /api from the login redirect so this reaches here.
 */
async function handle(request: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization");
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const admin = createAdminClient();
    const result = await settleDueDays(admin);
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

// Vercel Cron invokes via GET; allow POST for manual/testing too.
export const GET = handle;
export const POST = handle;
