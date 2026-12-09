import { describe, expect, it } from "vitest";
import { alertModeAt } from "../lib/alert-job";
import { isStale, nextUpdate } from "../lib/sync";

// IST = UTC + 5:30
const ist = (s: string) => new Date(`${s}+05:30`);

describe("sync schedule", () => {
  it("finds the next scheduled update", () => {
    expect(nextUpdate(ist("2026-12-10T01:25:00")).toISOString()).toBe(ist("2026-12-10T04:00:00").toISOString());
    expect(nextUpdate(ist("2026-12-10T04:00:00")).toISOString()).toBe(ist("2026-12-10T12:00:00").toISOString());
    expect(nextUpdate(ist("2026-12-10T15:10:00")).toISOString()).toBe(ist("2026-12-10T20:30:00").toISOString());
    expect(nextUpdate(ist("2026-12-10T21:00:00")).toISOString()).toBe(ist("2026-12-11T04:00:00").toISOString());
  });

  it("flags a forecast that missed its updates", () => {
    expect(isStale(ist("2026-12-10T04:01:00"), ist("2026-12-10T11:59:00"))).toBe(false);
    expect(isStale(ist("2026-12-09T20:31:00"), ist("2026-12-10T08:00:00"))).toBe(true);
  });

  it("sends alerts only at sensible hours", () => {
    expect(alertModeAt(ist("2026-12-10T20:31:00"))).toBe("evening");
    expect(alertModeAt(ist("2026-12-10T23:01:00"))).toBeNull(); // the 11 PM retry stays quiet
    expect(alertModeAt(ist("2026-12-10T04:01:00"))).toBe("morning");
    expect(alertModeAt(ist("2026-12-10T12:01:00"))).toBeNull();
  });
});
