// CI guard (SECURITY.md §11): a Client Component must never import a server-only
// module — that would risk bundling secrets (service-role key, encryption key,
// user tokens) or server-only APIs into the browser. Fails the build on violation.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = "apps/web";
// Modules that read secrets / are server-only and must stay out of the client bundle.
const FORBIDDEN = [
  "@/lib/supabase/server",
  "@/lib/supabase/admin",
  "@/lib/crypto",
  "@/lib/security/rate-limit",
  "@/lib/security/ssrf",
];

const violations = [];

function isClientComponent(src) {
  // The "use client" directive must be the first statement (allow leading comments/blank lines).
  const head = src.replace(/^\s*(\/\/[^\n]*\n|\/\*[\s\S]*?\*\/\s*)*/, "").slice(0, 40);
  return /^["']use client["']/.test(head);
}

function walk(dir) {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === ".next") continue;
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) {
      walk(p);
    } else if (/\.(ts|tsx)$/.test(entry)) {
      const src = readFileSync(p, "utf8");
      if (!isClientComponent(src)) continue;
      for (const mod of FORBIDDEN) {
        if (src.includes(`"${mod}"`) || src.includes(`'${mod}'`)) {
          violations.push(`${p} → imports server-only module ${mod}`);
        }
      }
    }
  }
}

walk(ROOT);

if (violations.length > 0) {
  console.error("❌ Client components importing server-only modules:\n" + violations.map((v) => "  " + v).join("\n"));
  process.exit(1);
}
console.log("✓ client-import guard: no client component imports a server-only module");
