import type { ScoreLabel } from "./scoring/types";

type RGB = [number, number, number];

const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const toHex = ([r, g, b]: RGB) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const mix = (a: string, b: string, t: number) => {
  const A = hex(a);
  const B = hex(b);
  return toHex([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]);
};
const smooth = (t: number) => t * t * (3 - 2 * t);

export const LABEL_COLOR: Record<ScoreLabel, string> = {
  Poor: "#7c86a6",
  Fair: "#b29ccf",
  Good: "#f6a96b",
  Great: "#f47a63",
  Epic: "#ee4f8a",
};

const RAMP: [number, string][] = [
  [0, "#5d6787"],
  [25, "#9d8fc0"],
  [45, "#f2a66a"],
  [65, "#f4775f"],
  [85, "#ec4c86"],
  [100, "#ff5fa0"],
];

/** Accent colour for a 0–100 score. Always pair with the number + label. */
export function scoreColor(score: number): string {
  const s = Math.max(0, Math.min(100, score));
  for (let i = 1; i < RAMP.length; i++) {
    const [b, cb] = RAMP[i];
    const [a, ca] = RAMP[i - 1];
    if (s <= b) return mix(ca, cb, (s - a) / (b - a));
  }
  return RAMP[RAMP.length - 1][1];
}

// Sky stops, zenith → horizon.
const DULL = ["#0b0f1e", "#1c2339", "#323c57", "#55607c"];
const MID = ["#0e0f2c", "#2c2558", "#8e4a7c", "#e49a72"];
const VIVID = ["#100a2e", "#4a1c6e", "#d9437f", "#ffb469"];

/** Four sky colours (zenith → horizon) for a predicted score. */
export function skyStops(score: number): string[] {
  const t = Math.max(0, Math.min(1, score / 100));
  if (t < 0.5) {
    const k = smooth(t / 0.5);
    return DULL.map((c, i) => mix(c, MID[i], k));
  }
  const k = smooth((t - 0.5) / 0.5);
  return MID.map((c, i) => mix(c, VIVID[i], k));
}

export function skyGradient(score: number, angle = 180): string {
  const [a, b, c, d] = skyStops(score);
  return `linear-gradient(${angle}deg, ${a} 0%, ${b} 38%, ${c} 74%, ${d} 100%)`;
}

export function confidenceLabel(c: number): "High" | "Medium" | "Low" {
  if (c >= 0.7) return "High";
  if (c >= 0.45) return "Medium";
  return "Low";
}

/** Compass point for a bearing, e.g. 113 → "ESE". */
export function compass(deg: number): string {
  const pts = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
  return pts[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
}
