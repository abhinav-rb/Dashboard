"use client";

import { useActionState } from "react";
import { color } from "@dashboard/ui";
import type { AuthState } from "@/lib/auth/actions";

type Action = (prev: AuthState, formData: FormData) => Promise<AuthState>;

const label: React.CSSProperties = {
  fontFamily: "var(--font-mono)",
  fontSize: 10,
  letterSpacing: "0.18em",
  color: color.dim,
};

const input: React.CSSProperties = {
  background: "rgba(4,6,12,.6)",
  border: `1px solid ${color.line}`,
  color: color.text,
  fontFamily: "var(--font-display)",
  fontSize: 15,
  padding: "10px 12px",
  outline: "none",
  width: "100%",
};

/**
 * Shared email/password auth form (login + signup). The submit and Google actions
 * are passed in as server actions; validation + errors are server-side.
 */
export function AuthForm({
  submit,
  google,
  cta,
}: {
  submit: Action;
  google: () => Promise<void>;
  cta: string;
}) {
  const [state, action, pending] = useActionState<AuthState, FormData>(submit, {});

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <form action={action} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <label htmlFor="email" style={label}>
            EMAIL
          </label>
          <input id="email" name="email" type="email" autoComplete="email" required style={input} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <label htmlFor="password" style={label}>
            PASSWORD
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            minLength={8}
            style={input}
          />
        </div>

        {state.error ? (
          <p style={{ color: color.red, fontFamily: "var(--font-mono)", fontSize: 12, margin: 0 }}>
            {state.error}
          </p>
        ) : null}
        {state.message ? (
          <p style={{ color: color.grn, fontFamily: "var(--font-mono)", fontSize: 12, margin: 0 }}>
            {state.message}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={pending}
          style={{
            background: "rgba(95,208,255,.12)",
            border: `1px solid ${color.cy}`,
            color: color.cy,
            fontFamily: "var(--font-mono)",
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: "0.2em",
            padding: "11px",
            cursor: pending ? "wait" : "pointer",
            opacity: pending ? 0.6 : 1,
          }}
        >
          {pending ? "…" : cta}
        </button>
      </form>

      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ flex: 1, height: 1, background: color.line }} />
        <span style={{ ...label, fontSize: 9 }}>OR</span>
        <span style={{ flex: 1, height: 1, background: color.line }} />
      </div>

      <form action={google}>
        <button
          type="submit"
          style={{
            width: "100%",
            background: "transparent",
            border: `1px solid ${color.line}`,
            color: color.text,
            fontFamily: "var(--font-mono)",
            fontSize: 12,
            letterSpacing: "0.14em",
            padding: "11px",
            cursor: "pointer",
          }}
        >
          CONTINUE WITH GOOGLE
        </button>
      </form>
    </div>
  );
}
