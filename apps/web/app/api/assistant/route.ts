import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { readJsonBody, PayloadError } from "@/lib/security/validate";

/**
 * BYOK assistant proxy (P7). The plumbing is real: authenticates the user, loads
 * their connected provider/model, validates the body. The actual model call is
 * DEFERRED (BUILD_PLAN §7.4) — capability prompts (plan-day / summarize / appraise)
 * come later. For now it returns a stub so the AI tab is fully wired end-to-end.
 *
 * When implemented: decrypt the user's key server-side (lib/crypto), dispatch
 * through a provider adapter, stream the reply. The key never reaches the client.
 */
const bodySchema = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(8000) }))
    .min(1)
    .max(50),
});

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  let body;
  try {
    body = await readJsonBody(request, bodySchema);
  } catch (e) {
    const status = e instanceof PayloadError ? e.status : 400;
    return NextResponse.json({ error: (e as Error).message }, { status });
  }

  const admin = createAdminClient();
  const { data: cred } = await admin
    .from("ai_credentials")
    .select("provider, model")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!cred) {
    return NextResponse.json({ error: "no_ai_connected", message: "Connect your AI provider first." }, { status: 400 });
  }

  const last = body.messages[body.messages.length - 1]?.content ?? "";
  const reply =
    `⧗ Assistant plumbing is live (provider: ${cred.provider} · model: ${cred.model}). ` +
    `Capability prompts are deferred (BUILD_PLAN §7.4) — soon I'll plan your day against your ` +
    `calendar, summarize your week, and appraise goals for points.\n\n` +
    `You said: "${last.slice(0, 240)}"`;

  return NextResponse.json({ reply });
}
