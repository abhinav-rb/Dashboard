"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { limitByKey, clientKey, RULES } from "@/lib/security/rate-limit";
import { siteUrl } from "@/lib/site-url";
import { credentialsSchema } from "./schema";

/**
 * Auth server actions (P2). All validation is server-side; errors are returned as
 * generic messages (never leak whether an email exists → avoids user enumeration).
 *
 * Rate limiting is enforced HERE, keyed by client IP — NOT via the middleware
 * path rule. Server Actions dispatch by action-id, so a POST to any route runs
 * this action; a path-based limit (which only matches /login,/signup) is therefore
 * bypassable (SECURITY.md §9f). The in-action, IP-keyed limit closes that.
 */

export type AuthState = { error?: string; message?: string };


/** 5 credential attempts / 15 min / IP, regardless of which path the action hit. */
async function authAttemptLimited(): Promise<boolean> {
  const key = `authact:${clientKey(await headers())}`;
  return (await limitByKey(key, RULES.auth)).limited;
}

const GENERIC_INVALID = "Enter a valid email and a password of at least 8 characters.";
const RATE_LIMITED = "Too many attempts. Please wait a few minutes and try again.";

export async function signIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: GENERIC_INVALID };
  if (await authAttemptLimited()) return { error: RATE_LIMITED };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  // Generic message on purpose — don't reveal whether the account exists.
  if (error) return { error: "Invalid email or password." };

  // Existing users land on the launch screen (press play → dashboard). New
  // signups go straight to "/" until the onboarding flow (POST_V1_ROADMAP §1)
  // takes over that path.
  redirect("/launch");
}

export async function signUp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: GENERIC_INVALID };
  if (await authAttemptLimited()) return { error: RATE_LIMITED };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    ...parsed.data,
    options: { emailRedirectTo: `${await siteUrl()}/auth/callback` },
  });
  if (error) return { error: error.message };

  // If email confirmation is off, Supabase returns a session → go home.
  if (data.session) redirect("/");
  return { message: "Check your email to confirm your account, then sign in." };
}

export async function signInWithGoogle(): Promise<void> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${await siteUrl()}/auth/callback` },
  });
  if (!error && data.url) redirect(data.url);
  redirect("/login?error=oauth");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
