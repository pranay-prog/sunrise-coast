import { describe, expect, it } from "vitest";
import { scoreSunrise, RAY_KM, type ScoreInput } from "../lib/scoring";
import { bell, hazeFactor } from "../lib/scoring/ray";

type Cover = { low?: number; mid?: number; high?: number };
function input(cover: (km: number) => Cover, extra: Partial<ScoreInput> = {}): ScoreInput {
  const ray = RAY_KM.map((km) => ({ km, low: 0, mid: 0, high: 0, ...cover(km) }));
  return {
    region: "south",
    facingAz: 90,
    sunriseAz: 113,
    sunrise: new Date("2026-12-10T00:45:00Z"),
    leadDays: 0,
    month: 12,
    models: (["ecmwf_ifs025", "gfs_seamless", "icon_seamless"] as const).map((model) => ({ model, ray, rh: 75, precip: 0 })),
    aod: 0.25,
    dust: null,
    pm25: null,
    ...extra,
  };
}

describe("ray model", () => {
  it("clear sky: sun visible, modest colour", () => {
    const r = scoreSunrise(input(() => ({})));
    expect(r.pSun).toBeGreaterThan(0.9);
    expect(r.colour).toBeGreaterThan(20);
    expect(r.colour).toBeLessThan(45);
  });

  it("high cloud overhead with a clear horizon is the best case", () => {
    const r = scoreSunrise(input((km) => (km <= 100 ? { high: 50 } : {})));
    expect(r.colour).toBeGreaterThanOrEqual(85);
    expect(r.label).toBe("Epic");
    expect(r.factors.some((f) => f.key === "canvas-high" && f.status === "good")).toBe(true);
  });

  it("more low cloud offshore lowers p_sun monotonically", () => {
    let prev = 2;
    for (const low of [0, 20, 40, 60, 80, 100]) {
      const r = scoreSunrise(input((km) => (km >= 25 && km <= 150 ? { low } : {})));
      expect(r.pSun).toBeLessThan(prev);
      prev = r.pSun;
    }
  });

  it("low cloud near the tangent point shades the canvas", () => {
    const lit = scoreSunrise(input((km) => (km <= 100 ? { high: 50 } : {})));
    const shaded = scoreSunrise(input((km) => (km <= 100 ? { high: 50 } : km >= 200 ? { low: 95 } : {})));
    expect(shaded.colour).toBeLessThan(lit.colour - 20);
    expect(shaded.factors.some((f) => f.key === "lightpath" && f.status === "bad")).toBe(true);
  });

  it("overcast low cloud is poor", () => {
    const r = scoreSunrise(input(() => ({ low: 100 })));
    expect(r.pSun).toBeLessThan(0.1);
    expect(r.label).toBe("Poor");
  });

  it("rain and heavy haze hurt", () => {
    const base = input((km) => (km <= 100 ? { high: 50 } : {}));
    const rainy = { ...base, models: base.models.map((m) => ({ ...m, precip: 2 })) };
    expect(scoreSunrise(rainy).colour).toBeLessThan(scoreSunrise(base).colour - 30);
    expect(scoreSunrise({ ...base, aod: 1.1 }).colour).toBeLessThan(scoreSunrise(base).colour - 15);
  });

  it("model disagreement lowers confidence", () => {
    const agree = scoreSunrise(input(() => ({ high: 40 })));
    const base = input(() => ({ high: 40 }));
    const ray2 = RAY_KM.map((km) => ({ km, low: 90, mid: 0, high: 0 }));
    const disagree = scoreSunrise({ ...base, models: [base.models[0], base.models[1], { ...base.models[2], ray: ray2 }] });
    expect(disagree.confidence).toBeLessThan(agree.confidence);
  });

  it("peak window sits before sunrise when clouds will light up", () => {
    const r = scoreSunrise(input((km) => (km <= 100 ? { high: 50 } : {})));
    expect(r.peakStart.getTime()).toBeLessThan(new Date("2026-12-10T00:45:00Z").getTime());
  });

  it("helpers", () => {
    expect(bell(50, 25, 75, 0.45)).toBe(1);
    expect(bell(100, 25, 75, 0.45)).toBeCloseTo(0.45);
    expect(hazeFactor(0.3)).toBeGreaterThan(hazeFactor(1.0));
  });
});
