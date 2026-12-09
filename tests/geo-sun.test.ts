import { describe, expect, it } from "vitest";
import { curvatureDropKm, destination, haversineKm } from "../lib/geo";
import { sunInfo } from "../lib/sun";
import { addDays, formatTime, istDate, nextSunriseDate } from "../lib/time";

describe("geo", () => {
  it("destination and haversine agree", () => {
    const chennai = { lat: 13.05, lon: 80.28 };
    for (const [bearing, d] of [[90, 100], [113, 400], [0, 50]]) {
      const p = destination(chennai, bearing, d);
      expect(haversineKm(chennai, p)).toBeCloseTo(d, 3);
    }
  });
  it("due east moves longitude, not latitude much", () => {
    const p = destination({ lat: 13, lon: 80 }, 90, 111);
    expect(p.lon).toBeGreaterThan(80.9);
    expect(Math.abs(p.lat - 13)).toBeLessThan(0.02);
  });
  it("curvature drop matches the known values", () => {
    expect(curvatureDropKm(100)).toBeCloseTo(0.785, 2);
    expect(curvatureDropKm(300)).toBeCloseTo(7.06, 1);
  });
});

describe("sun", () => {
  it("Chennai in December rises ESE around 6:15 IST", () => {
    const s = sunInfo("2026-12-10", 13.05, 80.28);
    expect(s.azimuth).toBeGreaterThan(110);
    expect(s.azimuth).toBeLessThan(117);
    expect(formatTime(s.sunrise)).toMatch(/^6:(0|1|2)\d AM$/);
    expect(s.civilDawn.getTime()).toBeLessThan(s.sunrise.getTime());
  });
  it("Chennai in June rises ENE", () => {
    const s = sunInfo("2026-06-21", 13.05, 80.28);
    expect(s.azimuth).toBeGreaterThan(62);
    expect(s.azimuth).toBeLessThan(70);
  });
});

describe("time", () => {
  it("next sunrise date flips at 7:30 IST", () => {
    expect(nextSunriseDate(new Date("2026-12-10T00:30:00Z"))).toBe("2026-12-10"); // 6:00 IST
    expect(nextSunriseDate(new Date("2026-12-10T03:00:00Z"))).toBe("2026-12-11"); // 8:30 IST
    expect(nextSunriseDate(new Date("2026-12-09T19:00:00Z"))).toBe("2026-12-10"); // 00:30 IST
  });
  it("istDate / addDays", () => {
    expect(istDate(new Date("2026-12-09T19:00:00Z"))).toBe("2026-12-10");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});
