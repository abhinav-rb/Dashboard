// SERVER-ONLY. BYOK provider adapters (BUILD_PLAN §7.4). One interface over
// Anthropic / OpenAI / Gemini / any OpenAI-compatible endpoint. Every outbound
// request goes through assertPublicUrl() + `redirect: "error"` (SECURITY.md §7
// anti-SSRF / anti-DNS-rebinding contract). The user's key is used only here,
// server-side, and is never returned to the client or written to logs.
import "server-only";
import { assertPublicUrl } from "@/lib/security/ssrf";
import { extractDelta, sseData, type AiProvider, type ChatMessage } from "./stream";

export type { AiProvider, ChatMessage };

export interface AiCredential {
  provider: AiProvider;
  model: string;
  apiKey: string;
  baseUrl?: string | null;
}

const ANTHROPIC_VERSION = "2023-06-01";
const MAX_TOKENS = 1024;

function openaiBase(cred: AiCredential): string {
  return cred.provider === "openai" ? "https://api.openai.com/v1" : (cred.baseUrl ?? "").replace(/\/+$/, "");
}

function authHeaders(cred: AiCredential): Record<string, string> {
  switch (cred.provider) {
    case "anthropic":
      return { "x-api-key": cred.apiKey, "anthropic-version": ANTHROPIC_VERSION };
    case "gemini":
      return { "x-goog-api-key": cred.apiKey };
    default: // openai + openai-compatible
      return { authorization: `Bearer ${cred.apiKey}` };
  }
}

/** GET-able models endpoint — used to validate a key cheaply on connect. */
function modelsUrl(cred: AiCredential): string {
  switch (cred.provider) {
    case "anthropic":
      return "https://api.anthropic.com/v1/models";
    case "gemini":
      return "https://generativelanguage.googleapis.com/v1beta/models";
    default:
      return `${openaiBase(cred)}/models`;
  }
}

function chatUrl(cred: AiCredential): string {
  switch (cred.provider) {
    case "anthropic":
      return "https://api.anthropic.com/v1/messages";
    case "gemini":
      return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cred.model)}:streamGenerateContent?alt=sse`;
    default:
      return `${openaiBase(cred)}/chat/completions`;
  }
}

function chatBody(cred: AiCredential, messages: ChatMessage[], system: string | undefined): unknown {
  switch (cred.provider) {
    case "anthropic":
      return {
        model: cred.model,
        max_tokens: MAX_TOKENS,
        ...(system ? { system } : {}),
        messages: messages.map((m) => ({ role: m.role, content: m.content })),
        stream: true,
      };
    case "gemini":
      return {
        contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
      };
    default: // openai + openai-compatible
      return {
        model: cred.model,
        messages: system ? [{ role: "system", content: system }, ...messages] : messages,
        stream: true,
      };
  }
}

/** Validate + resolve the URL (SSRF guard) then fetch with no redirect-follow. */
async function guardedFetch(url: string, init: RequestInit): Promise<Response> {
  await assertPublicUrl(url); // throws if the host resolves to a non-public address
  return fetch(url, { ...init, redirect: "error" });
}

/** Build a redacted Error from a non-2xx upstream response (never includes the key). */
async function upstreamError(res: Response): Promise<Error> {
  let msg = `provider returned ${res.status}`;
  try {
    const body = await res.text();
    const j = JSON.parse(body) as { error?: { message?: string } | string; message?: string };
    const m = (typeof j.error === "object" ? j.error?.message : j.error) ?? j.message;
    if (typeof m === "string" && m) msg = `${res.status}: ${m.slice(0, 240)}`;
  } catch {
    /* non-JSON body — keep the status-only message */
  }
  return new Error(msg);
}

/** Verify a key works by listing models (cheap, no generation). Throws on failure. */
export async function verifyCredential(cred: AiCredential): Promise<void> {
  const res = await guardedFetch(modelsUrl(cred), { method: "GET", headers: authHeaders(cred) });
  if (!res.ok) throw await upstreamError(res);
}

/**
 * Stream a chat completion, yielding text deltas as they arrive. Throws before
 * the first yield if the upstream rejects (bad key/model) so the caller can
 * return a proper status; a mid-stream failure ends the generator.
 */
export async function* streamChat(cred: AiCredential, messages: ChatMessage[], system?: string): AsyncGenerator<string> {
  const res = await guardedFetch(chatUrl(cred), {
    method: "POST",
    headers: { "content-type": "application/json", ...authHeaders(cred) },
    body: JSON.stringify(chatBody(cred, messages, system)),
  });
  if (!res.ok) throw await upstreamError(res);
  for await (const data of sseData(res)) {
    if (data === "[DONE]") return;
    let json: unknown;
    try {
      json = JSON.parse(data);
    } catch {
      continue; // keep-alive / comment line
    }
    const text = extractDelta(cred.provider, json);
    if (text) yield text;
  }
}
