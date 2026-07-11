import "server-only";
import { assertSafeBaseUrl } from "@/lib/security/validate";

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
  assertSafeBaseUrl(origin); // throws if not https / private host
  const res = await fetch(`${origin}/api/v1/users/self/todo?per_page=20`, {
    headers: { Authorization: `Bearer ${token}` },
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
