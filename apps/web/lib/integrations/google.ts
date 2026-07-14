// SERVER-ONLY. Network side of the Google OAuth / Calendar connector. All
// outbound requests go through assertPublicUrl() + `redirect: "error"`
// (SECURITY.md §7). The client secret + user tokens live only here, server-side.
import "server-only";
import { assertPublicUrl } from "@/lib/security/ssrf";
import { GOOGLE_TOKEN_ENDPOINT, type GCalEvent } from "./google-oauth";

const CALENDAR_EVENTS = "https://www.googleapis.com/calendar/v3/calendars/primary/events";

export interface GoogleTokens {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope?: string;
  id_token?: string;
}

export function googleConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

/** The public client id (safe to send to Google in the consent URL). Throws if unset. */
export function googleClientId(): string {
  const id = process.env.GOOGLE_CLIENT_ID;
  if (!id) throw new Error("Google OAuth is not configured on this server.");
  return id;
}

function oauthCreds(): { clientId: string; clientSecret: string } {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("Google OAuth is not configured on this server.");
  return { clientId, clientSecret };
}

async function tokenRequest(body: Record<string, string>): Promise<GoogleTokens> {
  await assertPublicUrl(GOOGLE_TOKEN_ENDPOINT);
  const res = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body).toString(),
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Google token endpoint returned ${res.status}`);
  return (await res.json()) as GoogleTokens;
}

/** Exchange an authorization code for tokens. `redirectUri` must match the one
 *  used to start the flow (and a registered URI in the Cloud console). */
export async function exchangeCodeForTokens(code: string, redirectUri: string): Promise<GoogleTokens> {
  const { clientId, clientSecret } = oauthCreds();
  return tokenRequest({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
  });
}

export async function refreshAccessToken(refreshToken: string): Promise<GoogleTokens> {
  const { clientId, clientSecret } = oauthCreds();
  return tokenRequest({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });
}

/** Fetch the user's primary-calendar events in [timeMin, timeMax). */
export async function fetchCalendarEvents(accessToken: string, timeMin: string, timeMax: string): Promise<GCalEvent[]> {
  const url = new URL(CALENDAR_EVENTS);
  url.searchParams.set("timeMin", timeMin);
  url.searchParams.set("timeMax", timeMax);
  url.searchParams.set("singleEvents", "true");
  url.searchParams.set("orderBy", "startTime");
  url.searchParams.set("maxResults", "250");
  await assertPublicUrl(url.toString());
  const res = await fetch(url, {
    headers: { authorization: `Bearer ${accessToken}` },
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Google Calendar returned ${res.status}`);
  const data = (await res.json()) as { items?: GCalEvent[] };
  return Array.isArray(data.items) ? data.items : [];
}
