"use client";

import { useActionState, useState } from "react";
import { color } from "@dashboard/ui";
import type { AiStatus } from "@/lib/data/ai";
import { connectAI, disconnectAI, type AiConnectState } from "@/lib/actions/ai";

const mono = "var(--font-mono)";
const disp = "var(--font-display)";
const PROVIDERS = [
  ["anthropic", "Anthropic (Claude)"],
  ["openai", "OpenAI"],
  ["gemini", "Google Gemini"],
  ["openai-compatible", "OpenAI-compatible (custom)"],
] as const;
const QUICK = [
  { label: "Plan my day", action: "plan-day" },
  { label: "Summarize this week", action: "summarize-week" },
  { label: "Appraise a goal", action: "appraise-goal" },
  { label: "Where am I slipping?", action: "where-slipping" },
] as const;

type Msg = { role: "user" | "assistant"; content: string };

export function AiConsole({ status }: { status: AiStatus }) {
  const [state, action, pending] = useActionState<AiConnectState, FormData>(connectAI, {});
  const [provider, setProvider] = useState<string>("anthropic");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async (content: string, action?: string) => {
    const c = content.trim();
    if (!c || busy) return;
    const next: Msg[] = [...messages, { role: "user", content: c }];
    setMessages(next);
    setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: next, ...(action ? { action } : {}) }),
      });

      // Errors come back as JSON with a non-2xx status; success streams plain text.
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        setMessages((m) => [...m, { role: "assistant", content: data.message ?? data.error ?? "Request failed." }]);
        return;
      }

      // Append an empty assistant message, then fill it as chunks stream in.
      setMessages((m) => [...m, { role: "assistant", content: "" }]);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        if (chunk) setMessages((m) => m.map((msg, i) => (i === m.length - 1 ? { ...msg, content: msg.content + chunk } : msg)));
      }
    } catch {
      setMessages((m) => [...m, { role: "assistant", content: "Request failed." }]);
    } finally {
      setBusy(false);
    }
  };

  const input_ = (props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <input {...props} style={{ width: "100%", background: "rgba(4,6,12,.6)", border: `1px solid ${color.line}`, color: color.text, font: `500 13px/1 ${disp}`, padding: "9px 10px", outline: "none", ...props.style }} />
  );

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,340px)", gap: 18, alignItems: "start" }}>
      {/* chat */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12, border: `1px solid ${color.line}`, background: color.panel, padding: 16, minHeight: 460 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ width: 6, height: 6, background: color.cy, boxShadow: `0 0 8px ${color.cy}` }} />
          <span style={{ font: `700 11px/1 ${mono}`, letterSpacing: ".2em", color: color.cy }}>ASSISTANT</span>
          <span style={{ flex: 1 }} />
          <span style={{ font: `500 9px/1 ${mono}`, color: status.connected ? color.grn : color.faint }}>
            {status.connected ? `● ${status.provider}/${status.model}` : "○ not connected"}
          </span>
        </div>

        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 10, overflowY: "auto", padding: "6px 2px" }}>
          {messages.length === 0 && (
            <div style={{ font: `500 12px/1.6 ${mono}`, color: color.faint }}>
              {status.connected ? "Ask anything, or try a quick action below — grounded in your real habits, tasks, and history." : "Connect your AI provider on the right to start."}
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} style={{ alignSelf: m.role === "user" ? "flex-end" : "flex-start", maxWidth: "82%", padding: "9px 12px", border: `1px solid ${m.role === "user" ? color.cy + "55" : color.line}`, background: m.role === "user" ? "rgba(95,208,255,.08)" : "rgba(95,175,255,.03)", font: `400 13px/1.5 ${disp}`, color: color.text, whiteSpace: "pre-wrap" }}>
              {m.content}
            </div>
          ))}
          {busy && <div style={{ font: `500 11px/1 ${mono}`, color: color.dim }}>◇ thinking…</div>}
        </div>

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {QUICK.map((q) => (
            <button key={q.action} onClick={() => send(q.label, q.action)} disabled={!status.connected || busy} style={{ font: `600 9px/1 ${mono}`, letterSpacing: ".08em", padding: "6px 9px", cursor: status.connected ? "pointer" : "not-allowed", border: `1px solid ${color.line}`, background: "transparent", color: color.dim, opacity: status.connected ? 1 : 0.5 }}>{q.label}</button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send(input)} placeholder={status.connected ? "Message…" : "Connect your AI first"} disabled={!status.connected} style={{ flex: 1, background: "rgba(4,6,12,.6)", border: `1px solid ${color.line}`, color: color.text, font: `500 13px/1 ${disp}`, padding: "10px 11px", outline: "none" }} />
          <button onClick={() => send(input)} disabled={!status.connected || busy} style={{ background: "rgba(95,208,255,.12)", border: `1px solid ${color.cy}`, color: color.cy, font: `700 10px/1 ${mono}`, letterSpacing: ".14em", padding: "0 14px", cursor: "pointer" }}>SEND</button>
        </div>
      </div>

      {/* connect panel */}
      <div style={{ border: `1px solid ${color.line}`, background: color.panel, padding: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
          <span style={{ width: 6, height: 6, background: color.vi, boxShadow: `0 0 8px ${color.vi}` }} />
          <span style={{ font: `700 11px/1 ${mono}`, letterSpacing: ".2em", color: color.vi }}>CONNECT YOUR AI</span>
        </div>

        {status.connected ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ font: `500 12px/1.6 ${mono}`, color: color.dim }}>
              Connected: <span style={{ color: color.grn }}>{status.provider}</span> · {status.model}. Your key is encrypted and never leaves the server.
            </div>
            <form action={disconnectAI}>
              <button type="submit" style={{ width: "100%", background: "transparent", border: `1px solid ${color.red}66`, color: color.red, font: `700 10px/1 ${mono}`, letterSpacing: ".16em", padding: "10px", cursor: "pointer" }}>DISCONNECT</button>
            </form>
          </div>
        ) : (
          <form action={action} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <label style={{ font: `600 9px/1 ${mono}`, letterSpacing: ".14em", color: color.dim }}>PROVIDER</label>
            <select name="provider" value={provider} onChange={(e) => setProvider(e.target.value)} style={{ background: "rgba(4,6,12,.6)", border: `1px solid ${color.line}`, color: color.text, font: `500 13px/1 ${disp}`, padding: "9px 10px", outline: "none" }}>
              {PROVIDERS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
            <label style={{ font: `600 9px/1 ${mono}`, letterSpacing: ".14em", color: color.dim }}>MODEL</label>
            {input_({ name: "model", placeholder: provider === "anthropic" ? "claude-opus-4-8" : "model id", required: true })}
            {provider === "openai-compatible" && (
              <>
                <label style={{ font: `600 9px/1 ${mono}`, letterSpacing: ".14em", color: color.dim }}>BASE URL (https)</label>
                {input_({ name: "baseUrl", placeholder: "https://api.example.com/v1", required: true })}
              </>
            )}
            <label style={{ font: `600 9px/1 ${mono}`, letterSpacing: ".14em", color: color.dim }}>API KEY</label>
            {input_({ name: "apiKey", type: "password", placeholder: "sk-…", required: true, autoComplete: "off" })}
            {state.error && <div style={{ font: `500 11px/1.4 ${mono}`, color: color.red }}>{state.error}</div>}
            <button type="submit" disabled={pending} style={{ marginTop: 4, background: "rgba(180,140,255,.12)", border: `1px solid ${color.vi}`, color: color.vi, font: `700 10px/1 ${mono}`, letterSpacing: ".16em", padding: "10px", cursor: "pointer" }}>{pending ? "…" : "CONNECT"}</button>
            <div style={{ font: `500 9px/1.5 ${mono}`, color: "#3a4658" }}>You bring your own key. It&apos;s AES-encrypted at rest, decrypted only server-side, and never sent to the browser.</div>
          </form>
        )}
      </div>
    </div>
  );
}
