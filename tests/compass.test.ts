import { describe, expect, it } from "vitest";
import { countdown, headingFromOrientation, pitchFromBeta, projectToCamera, seaGuidance, sunPath, turn } from "../lib/compass";

describe("compass maths", () => {
  it("turns the short way round", () => {
    expect(turn(110, 90)).toBe(20);
    expect(turn(90, 110)).toBe(-20);
    expect(turn(10, 350)).toBe(20);
    expect(turn(350, 10)).toBe(-20);
    expect(turn(270, 90)).toBe(180);
  });

  it("reads a flat phone from alpha", () => {
    // alpha counts anticlockwise; a phone whose top points east has alpha 270.
    expect(headingFromOrientation(270, 0, 0)).toBeCloseTo(90);
    expect(headingFromOrientation(0, 0, 0)).toBeCloseTo(0);
  });

  it("reads an upright phone as the direction the camera looks, continuous with flat", () => {
    for (const alpha of [0, 45, 200, 270]) {
      const flat = headingFromOrientation(alpha, 20, 0);
      const upright = headingFromOrientation(alpha, 90, 0);
      expect(Math.abs(turn(upright, flat))).toBeLessThan(1);
    }
  });

  it("describes the sunrise relative to the sea", () => {
    expect(seaGuidance(113, 90)).toBe("23° to the right of straight out to sea");
    expect(seaGuidance(100, 120)).toBe("20° to the left of straight out to sea");
    expect(seaGuidance(92, 90)).toBe("straight out to sea");
  });

  it("puts the sun on the horizon at sunrise, climbing south-east (Puri, December)", () => {
    const path = sunPath("2026-12-11T00:40:57Z", 19.8, 85.83);
    expect(path[0].alt).toBeGreaterThan(-1.5);
    expect(path[0].alt).toBeLessThan(0.5);
    expect(path[0].az).toBeGreaterThan(110);
    expect(path[0].az).toBeLessThan(118);
    expect(path[4].alt).toBeGreaterThan(path[0].alt + 8);
    expect(path[4].az).toBeGreaterThan(path[0].az);
  });

  it("formats countdowns", () => {
    const now = new Date("2026-12-10T18:00:00Z");
    expect(countdown("2026-12-11T00:40:00Z", now)).toBe("in 6 h 40 min");
    expect(countdown("2026-12-10T18:05:00Z", now)).toBe("in 5 min");
    expect(countdown("2026-12-10T17:00:00Z", now)).toBe("1 h ago");
    expect(countdown("2026-12-10T18:00:30Z", now)).toBe("now");
  });

  it("projects into the camera frame", () => {
    expect(projectToCamera(113, 0, 113, 0, { h: 55, v: 70 })).toEqual({ x: 0.5, y: 0.5 });
    const right = projectToCamera(123, 0, 113, pitchFromBeta(90), { h: 55, v: 70 })!;
    expect(right.x).toBeGreaterThan(0.5);
    const tiltedUp = projectToCamera(113, 0, 113, 10, { h: 55, v: 70 })!;
    expect(tiltedUp.y).toBeGreaterThan(0.5); // horizon drops when you tilt up
    expect(projectToCamera(300, 0, 113, 0, { h: 55, v: 70 })).toBeNull();
  });
});
