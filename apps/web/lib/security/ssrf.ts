import "server-only";
import { lookup } from "node:dns/promises";
import { assertSafeBaseUrl } from "./validate";

/** True if an IP literal (v4 or v6) is loopback / private / link-local / unspecified. */
export function isPrivateIp(ip: string): boolean {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
    return (
      /^0\./.test(ip) ||
      /^127\./.test(ip) ||
      /^10\./.test(ip) ||
      /^192\.168\./.test(ip) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ||
      /^169\.254\./.test(ip) ||
      ip === "0.0.0.0" ||
      ip === "255.255.255.255"
    );
  }
  const h = ip.toLowerCase();
  return (
    h === "::1" ||
    h === "::" ||
    h.startsWith("::ffff:") ||
    /^f[cd]/.test(h) || // unique-local fc00::/7
    /^fe[89ab]/.test(h) // link-local fe80::/10
  );
}

/**
 * Runtime SSRF guard (SECURITY.md §7/§9b). Validates the URL's hostname (static
 * checks), then RESOLVES it and confirms every resolved address is public — this
 * is what defeats DNS-rebinding, where a hostname passes the static check but
 * resolves to a private IP. Call immediately before `fetch`, and fetch with
 * `redirect: "error"` so a redirect can't send you somewhere unvalidated.
 */
export async function assertPublicUrl(raw: string): Promise<URL> {
  const url = assertSafeBaseUrl(raw);
  const addrs = await lookup(url.hostname, { all: true });
  if (addrs.length === 0) throw new Error("host did not resolve");
  for (const a of addrs) {
    if (isPrivateIp(a.address)) throw new Error("host resolves to a non-public address");
  }
  return url;
}
