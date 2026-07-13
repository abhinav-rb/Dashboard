import { describe, it, expect } from "vitest";
import { extractDelta, sseData } from "../stream";

describe("extractDelta — per-provider streaming event shapes", () => {
  it("anthropic: text from content_block_delta only", () => {
    expect(extractDelta("anthropic", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Hel" } })).toBe("Hel");
    // non-text events yield nothing
    expect(extractDelta("anthropic", { type: "message_start", message: {} })).toBe("");
    expect(extractDelta("anthropic", { type: "content_block_stop", index: 0 })).toBe("");
  });

  it("openai + openai-compatible: choices[0].delta.content", () => {
    const ev = { choices: [{ index: 0, delta: { content: "lo" }, finish_reason: null }] };
    expect(extractDelta("openai", ev)).toBe("lo");
    expect(extractDelta("openai-compatible", ev)).toBe("lo");
    // role-only opening delta has no content
    expect(extractDelta("openai", { choices: [{ delta: { role: "assistant" } }] })).toBe("");
  });

  it("gemini: concatenates candidate parts", () => {
    const ev = { candidates: [{ content: { parts: [{ text: " wor" }, { text: "ld" }] } }] };
    expect(extractDelta("gemini", ev)).toBe(" world");
    expect(extractDelta("gemini", { candidates: [] })).toBe("");
  });

  it("never throws on malformed / empty events", () => {
    for (const p of ["anthropic", "openai", "gemini", "openai-compatible"] as const) {
      expect(extractDelta(p, {})).toBe("");
      expect(extractDelta(p, { delta: null })).toBe("");
    }
  });
});

/** Build a streaming Response from string chunks (chunk boundaries may split lines). */
function streamingResponse(chunks: string[]): Response {
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const c of chunks) controller.enqueue(enc.encode(c));
      controller.close();
    },
  });
  return new Response(body);
}

async function collect(res: Response): Promise<string[]> {
  const out: string[] = [];
  for await (const d of sseData(res)) out.push(d);
  return out;
}

describe("sseData — SSE line framing", () => {
  it("extracts data payloads and ignores other lines", async () => {
    const res = streamingResponse(["event: x\n", "data: {\"a\":1}\n", ": keep-alive\n", "data: [DONE]\n"]);
    expect(await collect(res)).toEqual(['{"a":1}', "[DONE]"]);
  });

  it("reassembles a data line split across chunk boundaries", async () => {
    const res = streamingResponse(["data: hel", "lo-wor", "ld\n", "data: next\n"]);
    expect(await collect(res)).toEqual(["hello-world", "next"]);
  });

  it("emits a trailing data line with no final newline", async () => {
    const res = streamingResponse(["data: tail"]);
    expect(await collect(res)).toEqual(["tail"]);
  });

  it("handles CRLF line endings", async () => {
    const res = streamingResponse(["data: a\r\n", "data: b\r\n"]);
    expect(await collect(res)).toEqual(["a", "b"]);
  });
});
