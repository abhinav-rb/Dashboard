// Pure SSE / streaming parsing for the BYOK adapters. Deliberately has NO
// `server-only` marker and no node imports so it stays unit-testable; the
// network side (fetch + SSRF guard) lives in adapters.ts.

export type AiProvider = "anthropic" | "openai" | "gemini" | "openai-compatible";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/** Yield each SSE `data:` payload (string after "data:") from a streaming response. */
export async function* sseData(res: Response): AsyncGenerator<string> {
  const reader = res.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).replace(/\r$/, "");
      buf = buf.slice(nl + 1);
      if (line.startsWith("data:")) yield line.slice(5).trim();
    }
  }
  const rest = buf.trim();
  if (rest.startsWith("data:")) yield rest.slice(5).trim();
}

/** Extract the incremental text delta from one parsed SSE event, per provider. */
export function extractDelta(provider: AiProvider, json: unknown): string {
  const j = json as Record<string, unknown>;
  if (provider === "anthropic") {
    if (j.type === "content_block_delta") {
      const delta = j.delta as { text?: string } | undefined;
      return delta?.text ?? "";
    }
    return "";
  }
  if (provider === "gemini") {
    const cands = j.candidates as Array<{ content?: { parts?: Array<{ text?: string }> } }> | undefined;
    return (cands?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
  }
  // openai + openai-compatible
  const choices = j.choices as Array<{ delta?: { content?: string } }> | undefined;
  return choices?.[0]?.delta?.content ?? "";
}
