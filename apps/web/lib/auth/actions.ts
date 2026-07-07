"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { credentialsSchema } from "./schema";

/**
 * Auth server actions (P2). All validation is server-side; errors are returned as
 * generic messages (never leak whether an email exists → avoids user enumeration).
 * Rate limiting for these POSTs is handled by middleware (auth rule: 5 / 15 min).
 */

export type AuthState = { error?: string; message?: string };

async function siteOrigin(): Promise<string> {
  return (await headers()).get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "";
}

const GENERIC_INVALID = "Enter a valid email and a password of at least 8 characters.";

export async function signIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: GENERIC_INVALID };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  // Generic message on purpose — don't reveal whether the account exists.
  if (error) return { error: "Invalid email or password." };

  redirect("/");
}

export async function signUp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: GENERIC_INVALID };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    ...parsed.data,
    options: { emailRedirectTo: `${await siteOrigin()}/auth/callback` },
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
    options: { redirectTo: `${await siteOrigin()}/auth/callback` },
  });
  if (!error && data.url) redirect(data.url);
  redirect("/login?error=oauth");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
