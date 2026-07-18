import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { readJsonBody, PayloadError } from "@/lib/security/validate";
import { limitByKey, RULES } from "@/lib/security/rate-limit";
import { decryptSecret } from "@/lib/crypto";
import { streamChat, type AiCredential, type AiProvider } from "@/lib/ai/adapters";
import { buildCapability, BASE_SYSTEM, type Capability } from "@/lib/ai/capabilities";

// Uses node:crypto (decrypt) and node:dns (SSRF re-check) — must run on Node.
export const runtime = "nodejs";

/**
 * BYOK assistant proxy (P7, real). Authenticates the user, per-user rate-limits,
 * loads + decrypts their key server-side, optionally grounds a quick-action prompt
 * in their real data, and STREAMS the provider's reply back as plain text. The key
 * never reaches the client, the response body, or logs.
 */
const bodySchema = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(8000) }))
    .min(1)
    .max(50),
  action: z.enum(["plan-day", "summarize-week", "where-slipping", "appraise-goal"]).optional(),
});

const STREAM_HEADERS = {
  "content-type": "text/plain; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
} as const;

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  // Per-user rate limit (follows the account, not the IP).
  const rl = await limitByKey(`ai:${user.id}`, RULES.ai);
  if (rl.limited) {
    return NextResponse.json({ error: "rate_limited", message: "Too many requests — slow down a moment." }, { status: 429 });
  }

  let body;
  try {
    body = await readJsonBody(request, bodySchema);
  } catch (e) {
    const status = e instanceof PayloadError ? e.status : 400;
    return NextResponse.json({ error: (e as Error).message }, { status });
  }

  const admin = createAdminClient();
  const { data: row } = await admin
    .from("ai_credentials")
    .select("provider, model, base_url, api_key_enc")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!row) {
    return NextResponse.json({ error: "no_ai_connected", message: "Connect your AI provider first." }, { status: 400 });
  }

  // Ground the quick-action prompts in the user's real data (read-only).
  let system = BASE_SYSTEM;
  if (body.action) {
    const cap = await buildCapability(body.action as Capability);
    if (cap.shortCircuit) return new Response(cap.shortCircuit, { headers: STREAM_HEADERS });
    if (cap.context) system = `${BASE_SYSTEM}\n\n${cap.context}`;
  }

  const apiKey = decryptSecret(row.api_key_enc);
  const cred: AiCredential = {
    provider: row.provider as AiProvider,
    model: row.model,
    apiKey,
    baseUrl: row.base_url,
  };

  // Prime the stream so a pre-stream failure (bad key/model) surfaces as a clean
  // status code; once the first chunk lands we can only stream and then close.
  const iterator = streamChat(cred, body.messages, system)[Symbol.asyncIterator]();
  let first: IteratorResult<string>;
  try {
    first = await iterator.next();
  } catch (e) {
    const detail = (e as Error).message.split(apiKey).join("***");
    return NextResponse.json({ error: "assistant_error", message: detail }, { status: 502 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        if (!first.done && first.value) controller.enqueue(encoder.encode(first.value));
        for (;;) {
          const next = await iterator.next();
          if (next.done) break;
          if (next.value) controller.enqueue(encoder.encode(next.value));
        }
      } catch {
        // Mid-stream failure: end the response cleanly (partial reply already sent).
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: STREAM_HEADERS });
}
