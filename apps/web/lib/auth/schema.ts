import { z } from "zod";

/**
 * Auth input schemas (P2). Kept separate from lib/security/validate.ts so the
 * auth flow validates its own inputs; mirrors the same "reject, don't truncate"
 * discipline. Enforced server-side in lib/auth/actions.ts.
 */
export const emailSchema = z.string().trim().email().max(320);
export const passwordSchema = z.string().min(8).max(128);

export const credentialsSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export type Credentials = z.infer<typeof credentialsSchema>;

/** Only allow same-site relative redirect targets — blocks open-redirect abuse. */
export function safeNext(next: string | null): string {
  if (!next) return "/";
  if (next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\")) return next;
  return "/";
}
