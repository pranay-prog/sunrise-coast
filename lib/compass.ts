/** Maths for the sunrise compass (pure, unit-tested). */
import * as SunCalc from "suncalc";
import { compass } from "./palette";

const RAD = Math.PI / 180;

/** Normalise to [0, 360). */
export const norm = (deg: number) => ((deg % 360) + 360) % 360;

/** Signed turn from `heading` to `target`, in (-180, 180]. Positive = turn right. */
export function turn(target: number, heading: number): number {
  const d = norm(target - heading);
  return d > 180 ? d - 360 : d;
}

/**
 * Compass heading (degrees clockwise from true-ish north) from a W3C
 * deviceorientation reading with absolute alpha.
 *
 * Held flat, this is the direction the top of the phone points. Tilted up
 * (as when using the camera), it is the direction the back camera looks. The
 * two agree as the phone is raised, so the needle doesn't jump.
 * `screenAngle` is screen.orientation.angle (0 in portrait).
 */
export function headingFromOrientation(alpha: number, beta: number, gamma: number, screenAngle = 0): number {
  if (Math.abs(beta) < 25 && Math.abs(gamma) < 25) return norm(360 - alpha + screenAngle);
  const [x, y, z] = [beta * RAD, gamma * RAD, alpha * RAD];
  const [cY, cZ, sX, sY, sZ] = [Math.cos(y), Math.cos(z), Math.sin(x), Math.sin(y), Math.sin(z)];
  const vx = -cZ * sY - sZ * sX * cY;
  const vy = -sZ * sY + cZ * sX * cY;
  return norm(Math.atan2(vx, vy) / RAD + screenAngle);
}

/** "Straight out to sea" guidance that works without any sensor. */
export function seaGuidance(sunriseAz: number, facingAz: number): string {
  const t = Math.round(turn(sunriseAz, facingAz));
  if (Math.abs(t) <= 4) return "straight out to sea";
  return `${Math.abs(t)}° to the ${t > 0 ? "right" : "left"} of straight out to sea`;
}

export function bearingText(az: number): string {
  return `${Math.round(norm(az))}° ${compass(norm(az))}`;
}

export interface PathPoint {
  /** Minutes after sunrise. */
  min: number;
  az: number;
  alt: number;
}

/** Where the sun will be in the first hour (every 15 min), for drawing its path. */
export function sunPath(sunrise: string | Date, lat: number, lon: number, minutes = [0, 15, 30, 45, 60]): PathPoint[] {
  const t0 = new Date(sunrise).getTime();
  return minutes.map((min) => {
    const p = SunCalc.getPosition(new Date(t0 + min * 60_000), lat, lon);
    return { min, az: p.azimuth, alt: p.altitude };
  });
}

/** "in 7 h 12 min", "in 4 min", "now", "38 min ago". */
export function countdown(target: string | Date, now: Date): string {
  const m = Math.round((new Date(target).getTime() - now.getTime()) / 60_000);
  if (Math.abs(m) <= 1) return "now";
  const a = Math.abs(m);
  const text = a >= 60 ? `${Math.floor(a / 60)} h${a % 60 ? ` ${a % 60} min` : ""}` : `${a} min`;
  return m > 0 ? `in ${text}` : `${text} ago`;
}

/** Screen position of a sky point in a camera view, or null if outside the frame. */
export function projectToCamera(
  az: number,
  alt: number,
  heading: number,
  pitch: number,
  fov: { h: number; v: number },
): { x: number; y: number } | null {
  const dx = turn(az, heading) / fov.h; // -0.5..0.5 inside the frame
  const dy = (pitch - alt) / fov.v;
  const x = 0.5 + dx;
  const y = 0.5 + dy;
  if (x < -0.1 || x > 1.1 || y < -0.1 || y > 1.1) return null;
  return { x, y };
}

/** Camera pitch above the horizon from deviceorientation beta (portrait): 90 = upright. */
export const pitchFromBeta = (beta: number) => beta - 90;
