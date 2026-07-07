import Link from "next/link";
import type { Metadata } from "next";
import { color } from "@dashboard/ui";
import { signUp, signInWithGoogle } from "@/lib/auth/actions";
import { AuthForm } from "../login/AuthForm";

export const metadata: Metadata = { title: "Create account — Daily Dashboard" };

export default function SignupPage() {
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
          NEW OPERATIVE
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
          CREATE YOUR ACCOUNT
        </p>

        <AuthForm submit={signUp} google={signInWithGoogle} cta="CREATE ACCOUNT ▸" />

        <p style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: color.dim, marginTop: 20 }}>
          Have an account?{" "}
          <Link href="/login" style={{ color: color.cy }}>
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
