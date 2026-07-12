import "server-only";
import { assertPublicUrl } from "@/lib/security/ssrf";

export interface CanvasItem {
  name: string;
  due: string | null;
}

/**
 * Canvas LMS connector — pulls the user's to-do (assignments needing attention).
 * Uses a personal access token (BUILD_PLAN §7.2). The institution origin is
 * re-validated against the SSRF guard before every fetch.
 *
 * NOTE (§9b): the SSRF guard is hostname-based; a hardened deploy should also
 * pin the resolved IP (DNS-rebinding). Fine for a prototype against public
 * canvas domains.
 */
export async function syncCanvasTodo(origin: string, token: string): Promise<CanvasItem[]> {
  await assertPublicUrl(origin); // static host checks + runtime resolved-IP check (anti-rebinding)
  const res = await fetch(`${origin}/api/v1/users/self/todo?per_page=20`, {
    headers: { Authorization: `Bearer ${token}` },
    redirect: "error", // a redirect can't bounce us to an unvalidated (internal) host
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Canvas API returned ${res.status}`);
  const data: unknown = await res.json();
  if (!Array.isArray(data)) return [];
  return data
    .map((t): CanvasItem => {
      const a = (t as { assignment?: { name?: string; due_at?: string }; context_name?: string }).assignment;
      return { name: a?.name ?? (t as { context_name?: string }).context_name ?? "Canvas item", due: a?.due_at ?? null };
    })
    .filter((x) => x.name);
}
