import { describe, it, expect } from "vitest";
import { mult } from "../rank";

describe("mult() — streak multiplier (spec §5 / §10.3)", () => {
  it("matches the spec's multiplier table", () => {
    expect(mult(1)).toBeCloseTo(1.0, 10);
    expect(mult(2)).toBeCloseTo(1.15, 10);
    expect(mult(3)).toBeCloseTo(1.3, 10);
    expect(mult(5)).toBeCloseTo(1.6, 10);
    expect(mult(7)).toBeCloseTo(1.9, 10);
    expect(mult(10)).toBeCloseTo(2.35, 10);
  });

  it("caps at 2.5x for streak length 11+", () => {
    expect(mult(11)).toBeCloseTo(2.5, 10);
    expect(mult(12)).toBeCloseTo(2.5, 10);
    expect(mult(100)).toBeCloseTo(2.5, 10);
  });

  it("clamps a streak length below 1 to 1.0x", () => {
    expect(mult(0)).toBeCloseTo(1.0, 10);
    expect(mult(-5)).toBeCloseTo(1.0, 10);
  });
});
