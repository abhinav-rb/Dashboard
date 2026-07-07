import Link from "next/link";
import type { Metadata } from "next";
import { color } from "@dashboard/ui";
import { signIn, signInWithGoogle } from "@/lib/auth/actions";
import { AuthForm } from "./AuthForm";

export const metadata: Metadata = { title: "Sign in — Daily Dashboard" };

export default function LoginPage() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: color.bg,
        padding: 24,
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 380,
          border: `1px solid ${color.line}`,
          background: color.panel,
          padding: 28,
        }}
      >
        <h1
          style={{
            fontFamily: "var(--font-display)",
            fontSize: 26,
            letterSpacing: "0.06em",
            color: color.text,
            margin: "0 0 4px",
          }}
        >
          OPERATIVE CONSOLE
        </h1>
        <p
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: 10,
            letterSpacing: "0.22em",
            color: color.dim,
            margin: "0 0 22px",
          }}
        >
          SIGN IN TO CONTINUE
        </p>

        <AuthForm submit={signIn} google={signInWithGoogle} cta="SIGN IN ▸" />

        <p style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: color.dim, marginTop: 20 }}>
          No account?{" "}
          <Link href="/signup" style={{ color: color.cy }}>
            Create one
          </Link>
        </p>
      </div>
    </main>
  );
}
