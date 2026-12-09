/**
 * v1 "ray" model: physics-flavoured heuristics for one weather model's view
 * of one sunrise.
 *
 * Geometry (sea-level observer, Earth radius 6371 km): a horizontal line of
 * sight is d²/2R above the sea at distance d — 0.2 km at 50 km, 0.8 km at
 * 100 km, 1.8 km at 150 km, 3.1 km at 200 km, 7 km at 300 km.
 *  • So the rising sun's disc is hidden by LOW cloud ~25–150 km out and by
 *    MID cloud ~150–300 km out, not by cloud right at the shore.
 *  • Before sunrise, cloud overhead at height H is lit by rays grazing the
 *    Earth √(2RH) east of us (~320 km for 8 km cirrus, ~225 km for 4 km
 *    altocumulus). Low cloud near that tangent point shades the "canvas".
 */
import type { LayerSample, ModelParts, ModelSample, ModelScore } from "./types";

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

function at(ray: LayerSample[], km: number): LayerSample {
  return ray.find((r) => r.km === km) ?? { km, low: 0, mid: 0, high: 0 };
}

function wmean(ray: LayerSample[], layer: "low" | "mid" | "high", weights: [number, number][]): number {
  let s = 0;
  let w = 0;
  for (const [km, wt] of weights) {
    s += at(ray, km)[layer] * wt;
    w += wt;
  }
  return w ? s / w : 0;
}

/** Ramps up to 1 by `a`%, stays 1 until `b`%, then falls to `end` at 100%. */
export function bell(c: number, a: number, b: number, end: number): number {
  if (c <= 0) return 0;
  if (c < a) return c / a;
  if (c <= b) return 1;
  return 1 - (1 - end) * ((c - b) / (100 - b));
}

/** Aerosol effect on colour: a little haze warms the light, a lot kills it. */
export function hazeFactor(aod: number | null): number {
  if (aod == null) return 1;
  if (aod < 0.15) return 0.97;
  if (aod < 0.45) return 1.05;
  if (aod < 0.7) return 1.05 - (aod - 0.45) * 1.2;
  return Math.max(0.4, 0.75 - (aod - 0.7) * 0.8);
}

export function rainFactor(precip: number): number {
  if (precip >= 1) return 0.35;
  if (precip >= 0.2) return 0.7;
  return 1;
}

export function mistFactor(rh: number): number {
  if (rh >= 95) return 0.7;
  if (rh >= 90) return 0.88;
  return 1;
}

export function scoreModel(s: ModelSample, aod: number | null, overLandPenalty = 1): ModelScore {
  const ray = s.ray;

  // ── Can we see the sun? ──
  const lowHorizon = wmean(ray, "low", [[25, 0.15], [50, 0.3], [100, 0.35], [150, 0.2]]);
  const midHorizon = wmean(ray, "mid", [[150, 0.3], [200, 0.4], [300, 0.3]]);
  const highHorizon = wmean(ray, "high", [[300, 0.5], [400, 0.5]]);
  const lowOverhead = at(ray, 0).low;
  const fog = Math.max(0, lowOverhead - 60) / 40;

  const clearPath =
    (1 - 0.92 * (lowHorizon / 100)) * (1 - 0.6 * (midHorizon / 100)) * (1 - 0.15 * (highHorizon / 100)) * (1 - 0.5 * fog);
  const rainF = rainFactor(s.precip);
  const mistF = mistFactor(s.rh);
  const pSun = clamp(clearPath * rainF * mistF * overLandPenalty, 0.01, 0.99);

  // ── Will there be colour? ──
  const canvasW: [number, number][] = [[0, 0.3], [25, 0.25], [50, 0.25], [100, 0.2]];
  const highCanvas = wmean(ray, "high", canvasW);
  const midCanvas = wmean(ray, "mid", canvasW);
  const lightPathHigh = 1 - 0.9 * (wmean(ray, "low", [[200, 0.25], [300, 0.4], [400, 0.35]]) / 100);
  const lightPathMid = 1 - 0.9 * (wmean(ray, "low", [[100, 0.25], [150, 0.35], [200, 0.4]]) / 100);
  const fHigh = bell(highCanvas, 25, 75, 0.45);
  const fMid = bell(midCanvas, 20, 55, 0.15);
  const view = 1 - 0.85 * (lowOverhead / 100);

  const cloudColour = (1 - (1 - fHigh * lightPathHigh * 0.95) * (1 - fMid * lightPathMid * 0.8)) * view;
  const glow = 0.32 * pSun;
  let raw = 1 - (1 - glow) * (1 - cloudColour);
  raw *= hazeFactor(aod) * rainF * (0.5 + 0.5 * mistF);
  const colour = Math.round(100 * clamp(raw));

  const parts: ModelParts = {
    lowHorizon,
    midHorizon,
    highHorizon,
    lowOverhead,
    highCanvas,
    midCanvas,
    lightPathHigh,
    lightPathMid,
    clearPath,
    cloudColour,
    glow,
    rh: s.rh,
    precip: s.precip,
  };
  return { model: s.model, pSun, colour, parts };
}
