import { describe, it, expect } from "vitest";
import { rolloverDay } from "../rollover";
import type { HeldPoints } from "@dashboard/types";

const bucket = (amount: number): HeldPoints => ({
  amount,
  originDate: "2026-06-30",
  status: "active",
});

describe("rolloverDay() — held-points decay & expiry (spec §8)", () => {
  it("releases half of the prior bucket when the gate reopens (85 → 42.5) and consumes it", () => {
    const r = rolloverDay({
      incoming: bucket(85),
      gateOpenedToday: true,
      todayHeldRaw: 0,
      today: "2026-07-01",
    });
    expect(r.released).toBeCloseTo(42.5, 10);
    expect(r.outgoing).toBeNull();
  });

  it("expires the prior bucket when the gate stays closed (85 → 0) and starts a fresh one", () => {
    const r = rolloverDay({
      incoming: bucket(85),
      gateOpenedToday: false,
      todayHeldRaw: 50,
      today: "2026-07-01",
    });
    expect(r.released).toBe(0);
    expect(r.outgoing).toEqual({ amount: 50, originDate: "2026-07-01", status: "active" });
  });

  it("does not stack — today's blocked points replace (never add to) the expired bucket", () => {
    const r = rolloverDay({
      incoming: bucket(85),
      gateOpenedToday: false,
      todayHeldRaw: 30,
      today: "2026-07-01",
    });
    expect(r.outgoing?.amount).toBe(30);
  });

  it("releases nothing when there is no prior bucket and the gate opens", () => {
    expect(
      rolloverDay({ incoming: null, gateOpenedToday: true, todayHeldRaw: 0, today: "2026-07-01" }),
    ).toEqual({ released: 0, outgoing: null });
  });

  it("carries a fresh bucket when the gate is closed and nothing was held before", () => {
    const r = rolloverDay({
      incoming: null,
      gateOpenedToday: false,
      todayHeldRaw: 42,
      today: "2026-07-01",
    });
    expect(r.released).toBe(0);
    expect(r.outgoing).toEqual({ amount: 42, originDate: "2026-07-01", status: "active" });
  });

  it("ignores an already-expired incoming bucket", () => {
    const r = rolloverDay({
      incoming: { amount: 85, originDate: "2026-06-29", status: "expired" },
      gateOpenedToday: true,
      todayHeldRaw: 0,
      today: "2026-07-01",
    });
    expect(r.released).toBe(0);
  });

  it("carries no bucket forward when a closed day held nothing", () => {
    const r = rolloverDay({
      incoming: null,
      gateOpenedToday: false,
      todayHeldRaw: 0,
      today: "2026-07-01",
    });
    expect(r.outgoing).toBeNull();
  });
});
