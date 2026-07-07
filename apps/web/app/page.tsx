import { color, TABS } from "@dashboard/ui";
import { rankInfo } from "@dashboard/engine";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/lib/auth/actions";

/**
 * P0 scaffold — a STATIC recreation of the console shell to prove the design
 * tokens, fonts, monorepo wiring, and engine are all connected. The rank chip
 * below is computed by the real @dashboard/engine (rankInfo), not hardcoded.
 * Interactivity + real data land in P2/P3.
 */

const SEED_POINTS = 3315; // prototype's default lifetime seed
const rank = rankInfo(SEED_POINTS);

const CONNECTIONS: { label: string; dot: string }[] = [
  { label: "G-CAL", dot: color.grn },
  { label: "HEALTH", dot: color.grn },
  { label: "CANVAS", dot: color.amber },
];

const HABITS = [
  { name: "Write once a day", done: true },
  { name: "Draw once a day", done: true },
  { name: "Learn something new", done: true },
  { name: "Read 20 pages", done: true },
  { name: "Meditate 10 minutes", done: false },
];

async function currentEmail(): Promise<string | null> {
  // Env-guarded so the local scaffold renders before a Supabase project is wired.
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return null;
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.email ?? null;
}

export default async function Home() {
  const email = await currentEmail();
  return (
    <main className="min-h-screen p-8 md:p-16" style={{ background: color.bg }}>
      {email ? (
        <div
          className="mx-auto mb-3 flex max-w-[1480px] items-center justify-end gap-3"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          <span style={{ fontSize: 11, color: color.dim }}>{email}</span>
          <form action={signOut}>
            <button
              type="submit"
              style={{
                background: "transparent",
                border: `1px solid ${color.line}`,
                color: color.dim,
                fontSize: 10,
                letterSpacing: "0.16em",
                padding: "5px 10px",
                cursor: "pointer",
              }}
            >
              SIGN OUT
            </button>
          </form>
        </div>
      ) : null}
      <div
        className="relative mx-auto max-w-[1480px] overflow-hidden border p-6"
        style={{
          borderColor: "rgba(95,175,255,.22)",
          background: color.console,
          backgroundImage:
            "linear-gradient(rgba(95,175,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(95,175,255,.035) 1px,transparent 1px)",
          backgroundSize: "44px 44px, 44px 44px",
        }}
      >
        {/* ambient scanline */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 z-0 h-36 opacity-50"
          style={{
            background: "linear-gradient(180deg,rgba(95,208,255,.10),transparent)",
            animation: "scanmove 7s linear infinite",
          }}
        />

        {/* TOP BAR */}
        <header className="relative z-10 flex items-center justify-between pb-4">
          <div className="flex items-center gap-4">
            <div
              style={{
                width: 26,
                height: 30,
                border: `2px solid ${color.cy}`,
                borderBottom: "none",
                clipPath: "polygon(0 0,100% 0,100% 64%,50% 100%,0 64%)",
                boxShadow: `0 0 14px ${color.cy}80`,
              }}
            />
            <div>
              <div
                className="text-[17px] font-bold tracking-[0.28em]"
                style={{ fontFamily: "var(--font-display)", color: color.text }}
              >
                OPERATIVE&nbsp;CONSOLE
              </div>
              <div
                className="mt-1 text-[10px] tracking-[0.26em]"
                style={{ color: color.dim }}
              >
                DAILY OPERATIONS CONSOLE
              </div>
            </div>
          </div>

          <div className="flex items-center gap-6">
            <div className="hidden items-center gap-4 md:flex">
              {CONNECTIONS.map((c) => (
                <div key={c.label} className="flex items-center gap-2">
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ background: c.dot, boxShadow: `0 0 8px ${c.dot}` }}
                  />
                  <span className="text-[10px] tracking-[0.14em]" style={{ color: color.dim }}>
                    {c.label}
                  </span>
                </div>
              ))}
            </div>
            <div
              className="flex items-center gap-3 border px-4 py-2"
              style={{ borderColor: color.line, background: "rgba(95,175,255,.05)" }}
            >
              <span
                className="text-[11px] font-semibold tracking-[0.16em]"
                style={{ color: color.vi }}
              >
                {rank.name} · R{rank.r}
              </span>
              <span className="h-4 w-px" style={{ background: color.line }} />
              <span
                className="text-[13px] font-bold"
                style={{ fontFamily: "var(--font-display)", color: color.cy }}
              >
                {SEED_POINTS.toLocaleString()}
                <span className="ml-1 text-[9px]" style={{ color: color.dim }}>
                  PTS
                </span>
              </span>
              <span className="h-4 w-px" style={{ background: color.line }} />
              <span className="text-[11px] font-semibold" style={{ color: color.mag }}>
                🔥 17d
              </span>
            </div>
          </div>
        </header>

        {/* TAB STRIP */}
        <nav
          className="relative z-10 mb-6 flex gap-1 border-b"
          style={{ borderColor: color.line }}
        >
          {TABS.map((t) => {
            const active = t.key === "home";
            return (
              <div
                key={t.key}
                className="flex items-center gap-2 px-4 py-3 text-[11px] font-bold tracking-[0.18em]"
                style={{
                  color: active ? color.cy : color.dim,
                  borderBottom: active ? `2px solid ${color.cy}` : "2px solid transparent",
                  background: active ? "rgba(95,208,255,.06)" : "transparent",
                }}
              >
                <span aria-hidden>{t.icon}</span>
                <span>{t.label}</span>
              </div>
            );
          })}
        </nav>

        {/* BODY — placeholder modules proving the layout + tokens */}
        <section className="relative z-10 grid gap-5 md:grid-cols-[360px_1fr]">
          {/* Daily Habits placeholder */}
          <div className="border p-4" style={{ borderColor: color.line, background: color.panel }}>
            <div className="mb-3 flex items-center gap-2">
              <span
                className="inline-block h-1.5 w-1.5"
                style={{ background: color.cy, boxShadow: `0 0 8px ${color.cy}` }}
              />
              <span
                className="text-[11px] font-bold tracking-[0.2em]"
                style={{ color: color.cy }}
              >
                DAILY HABITS
              </span>
            </div>
            {HABITS.map((h) => (
              <div
                key={h.name}
                className="flex items-center gap-3 border-t py-3"
                style={{ borderColor: "rgba(95,175,255,.07)" }}
              >
                <span
                  className="inline-flex h-4 w-4 items-center justify-center text-[10px]"
                  style={{
                    border: `1px solid ${h.done ? color.cy : color.faint}`,
                    background: h.done ? "rgba(95,208,255,.12)" : "transparent",
                    color: color.cy,
                  }}
                >
                  {h.done ? "✓" : ""}
                </span>
                <span
                  className="flex-1 text-[14px]"
                  style={{
                    fontFamily: "var(--font-display)",
                    color: h.done ? color.dim : color.text,
                    textDecoration: h.done ? "line-through" : "none",
                  }}
                >
                  {h.name}
                </span>
                <span className="text-[9px] tracking-[0.12em]" style={{ color: color.faint }}>
                  +20
                </span>
              </div>
            ))}
          </div>

          {/* Status panel */}
          <div
            className="flex flex-col justify-center border p-8"
            style={{ borderColor: "rgba(95,175,255,.3)", background: color.panel }}
          >
            <div className="text-[11px] tracking-[0.26em]" style={{ color: color.cy }}>
              PHASE 0 · SCAFFOLD ONLINE
            </div>
            <h1
              className="mt-3 text-[34px] font-bold leading-none"
              style={{ fontFamily: "var(--font-display)", color: color.text }}
            >
              Monorepo + design tokens wired.
            </h1>
            <p className="mt-4 max-w-xl text-[13px] leading-relaxed" style={{ color: color.dim }}>
              Next.js on Vercel · Supabase backend · shared{" "}
              <code style={{ color: color.vi }}>@dashboard/engine</code> computing the rank chip
              above from a live <code style={{ color: color.vi }}>rankInfo()</code> call. Habits,
              tasks, the progress dial, and real per-day persistence arrive in P2–P4. Nothing is
              deployed or pushed until the security pass.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
