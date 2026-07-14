import { describe, it, expect } from "vitest";
import { buildConsentUrl, decodeIdTokenEmail, dayRangeIso, mapEventToScheduleItem, GOOGLE_SCOPES, GOOGLE_HEALTH_SCOPES } from "../google-oauth";

describe("buildConsentUrl", () => {
  it("includes the required OAuth params", () => {
    const u = new URL(buildConsentUrl({ clientId: "cid.apps.googleusercontent.com", redirectUri: "https://app.example.com/api/integrations/google/callback", state: "xyz" }));
    expect(u.origin + u.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(u.searchParams.get("client_id")).toBe("cid.apps.googleusercontent.com");
    expect(u.searchParams.get("redirect_uri")).toBe("https://app.example.com/api/integrations/google/callback");
    expect(u.searchParams.get("response_type")).toBe("code");
    expect(u.searchParams.get("access_type")).toBe("offline"); // needed for a refresh token
    expect(u.searchParams.get("prompt")).toBe("consent");
    expect(u.searchParams.get("state")).toBe("xyz");
    expect(u.searchParams.get("scope")).toBe(GOOGLE_SCOPES.join(" "));
  });

  it("uses the Google Health scopes when provided", () => {
    const u = new URL(buildConsentUrl({ clientId: "c", redirectUri: "https://app.example.com/api/integrations/google-health/callback", state: "s", scopes: GOOGLE_HEALTH_SCOPES }));
    expect(u.searchParams.get("scope")).toBe(GOOGLE_HEALTH_SCOPES.join(" "));
    expect(u.searchParams.get("scope")).toContain("googlehealth.activity_and_fitness.readonly");
    expect(u.searchParams.get("scope")).toContain("googlehealth.sleep.readonly");
    expect(u.searchParams.get("access_type")).toBe("offline");
  });
});

describe("decodeIdTokenEmail", () => {
  it("reads email from a JWT payload", () => {
    const payload = Buffer.from(JSON.stringify({ email: "user@gmail.com", sub: "1" })).toString("base64url");
    expect(decodeIdTokenEmail(`header.${payload}.sig`)).toBe("user@gmail.com");
  });
  it("returns null on missing/garbage tokens", () => {
    expect(decodeIdTokenEmail(null)).toBeNull();
    expect(decodeIdTokenEmail("notajwt")).toBeNull();
    expect(decodeIdTokenEmail("a.!!!.c")).toBeNull();
  });
});

describe("dayRangeIso — timezone-correct day bounds", () => {
  it("America/New_York (EDT, -4) → local midnight is 04:00 UTC", () => {
    const { timeMin, timeMax } = dayRangeIso("2026-07-15", "America/New_York");
    expect(timeMin).toBe("2026-07-15T04:00:00.000Z");
    expect(timeMax).toBe("2026-07-16T04:00:00.000Z");
  });
  it("UTC → plain midnight bounds", () => {
    const { timeMin, timeMax } = dayRangeIso("2026-01-01", "UTC");
    expect(timeMin).toBe("2026-01-01T00:00:00.000Z");
    expect(timeMax).toBe("2026-01-02T00:00:00.000Z");
  });
});

describe("mapEventToScheduleItem", () => {
  const DAY = "2026-07-15";
  it("maps a timed event to minutes-from-midnight in the user's tz", () => {
    const m = mapEventToScheduleItem({ start: { dateTime: "2026-07-15T13:30:00Z" }, end: { dateTime: "2026-07-15T14:30:00Z" }, summary: "Standup" }, "UTC", DAY);
    expect(m).toEqual({ start_min: 810, end_min: 870, title: "Standup" });
  });
  it("reads the event in the target timezone (EDT shifts the wall clock)", () => {
    // 13:30 UTC == 09:30 EDT → 570 min
    const m = mapEventToScheduleItem({ start: { dateTime: "2026-07-15T13:30:00Z" }, end: { dateTime: "2026-07-15T14:00:00Z" } }, "America/New_York", DAY);
    expect(m?.start_min).toBe(570);
    expect(m?.end_min).toBe(600);
    expect(m?.title).toBe("Untitled event");
  });
  it("skips all-day (date-only) events", () => {
    expect(mapEventToScheduleItem({ start: { date: "2026-07-15" }, end: { date: "2026-07-16" }, summary: "Holiday" }, "UTC", DAY)).toBeNull();
  });
  it("maps an event ending at next-day midnight to end-of-day (24:00), not a stub", () => {
    // 18:00 → 00:00 next day: full evening block, end clamps to 1440
    const m = mapEventToScheduleItem({ start: { dateTime: "2026-07-15T18:00:00Z" }, end: { dateTime: "2026-07-16T00:00:00Z" }, summary: "Deep work" }, "UTC", DAY);
    expect(m).toEqual({ start_min: 1080, end_min: 1440, title: "Deep work" });
  });
  it("anchors an overnight event that STARTED yesterday to 00:00 of today", () => {
    // yesterday 22:00 → today 07:00: on today's timeline it is 00:00–07:00
    const m = mapEventToScheduleItem({ start: { dateTime: "2026-07-14T22:00:00Z" }, end: { dateTime: "2026-07-15T07:00:00Z" } }, "UTC", DAY);
    expect(m).toEqual({ start_min: 0, end_min: 420, title: "Untitled event" });
  });
  it("clamps an event running past midnight to 24:00", () => {
    const m = mapEventToScheduleItem({ start: { dateTime: "2026-07-15T23:00:00Z" }, end: { dateTime: "2026-07-16T02:00:00Z" } }, "UTC", DAY);
    expect(m).toEqual({ start_min: 1380, end_min: 1440, title: "Untitled event" });
  });
  it("returns null for an event that doesn't touch the target day", () => {
    expect(mapEventToScheduleItem({ start: { dateTime: "2026-07-16T09:00:00Z" }, end: { dateTime: "2026-07-16T10:00:00Z" } }, "UTC", DAY)).toBeNull();
  });
});
