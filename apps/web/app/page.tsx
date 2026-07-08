import { color } from "@dashboard/ui";
import { getHomeData } from "@/lib/data/home";
import { HomeConsole } from "./HomeConsole";

/**
 * HOME (P3) — loads the user's real per-day state server-side and renders the
 * interactive console. Route protection (middleware) redirects unauthenticated
 * users to /login, so `data` is normally present; the null branch covers the
 * local scaffold with no backend wired.
 */
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date } = await searchParams;
  const data = await getHomeData(date);

  if (!data) {
    return (
      <main
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: color.bg,
          padding: 24,
          textAlign: "center",
        }}
      >
        <div style={{ maxWidth: 460 }}>
          <div style={{ font: "700 13px/1 var(--font-mono)", letterSpacing: ".28em", color: color.cy }}>
            OPERATIVE CONSOLE
          </div>
          <p style={{ font: "500 13px/1.6 var(--font-mono)", color: color.dim, marginTop: 14 }}>
            No session. Sign in to load your console — or, if you&apos;re running the
            local scaffold, add your Supabase keys to <code style={{ color: color.vi }}>apps/web/.env.local</code>.
          </p>
        </div>
      </main>
    );
  }

  return <HomeConsole data={data} />;
}
