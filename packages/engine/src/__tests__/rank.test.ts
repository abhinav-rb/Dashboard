import { describe, it, expect } from "vitest";
import { rankInfo } from "../rank";

describe("rankInfo() — rank ladder (spec §9 / §10.1)", () => {
  it("floors negative and zero totals at Rank 8 - III / 0%", () => {
    for (const p of [-100, -1, 0]) {
      const r = rankInfo(p);
      expect(r.r).toBe(8);
      expect(r.name).toBe("DORMANT");
      expect(r.tier).toBe("III");
      expect(r.pct).toBe(0);
    }
  });

  it("detects the III/II/I tier boundaries within a rank", () => {
    expect(rankInfo(49).tier).toBe("III");
    expect(rankInfo(50).tier).toBe("II"); // t2 boundary
    expect(rankInfo(149).tier).toBe("II");
    expect(rankInfo(150).tier).toBe("I"); // t1 boundary
    expect(rankInfo(299).tier).toBe("I");
  });

  it("advances to the next rank at the rank boundary", () => {
    expect(rankInfo(299).r).toBe(8);
    expect(rankInfo(300).r).toBe(7);
    expect(rankInfo(300).name).toBe("SPARK");
  });

  it("places the prototype's 3315 seed at OVERCLOCK (R3) - tier II", () => {
    const r = rankInfo(3315);
    expect(r.r).toBe(3);
    expect(r.name).toBe("OVERCLOCK");
    expect(r.tier).toBe("II");
  });

  it("reports the correct toNext and label toward the next boundary", () => {
    // p=290 sits in Rank 8 tier I [150,300): toNext = ceil(300 - 290) = 10.
    expect(rankInfo(290).toNext).toBe(10);
    expect(rankInfo(290).nextLabel).toBe("TO RANK 7");
    expect(rankInfo(10).nextLabel).toBe("TO TIER II"); // tier III
    expect(rankInfo(60).nextLabel).toBe("TO TIER I"); // tier II
  });

  it("reports 0% progress at the start of each tier", () => {
    expect(rankInfo(0).pct).toBe(0);
    expect(rankInfo(50).pct).toBe(0);
    expect(rankInfo(150).pct).toBe(0);
  });

  it("pins SINGULARITY - I / MAX RANK at the 6,600 ceiling", () => {
    for (const p of [6600, 7000, 99999]) {
      const r = rankInfo(p);
      expect(r.r).toBe(1);
      expect(r.name).toBe("SINGULARITY");
      expect(r.tier).toBe("I");
      expect(r.pct).toBe(100);
      expect(r.toNext).toBe(0);
      expect(r.nextLabel).toBe("MAX RANK");
    }
  });

  it("labels SINGULARITY tier I below the ceiling toward MAX — never 'TO RANK 0' (verifier fix)", () => {
    for (const p of [5925, 6000, 6599]) {
      const r = rankInfo(p);
      expect(r.r).toBe(1);
      expect(r.tier).toBe("I");
      expect(r.nextLabel).toBe("TO MAX RANK");
      expect(r.nextLabel).not.toContain("RANK 0");
    }
    expect(rankInfo(5925).toNext).toBe(675);
    expect(rankInfo(6599).toNext).toBe(1);
  });
});
