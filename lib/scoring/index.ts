import { scoreModel } from "./ray";
import { labelFor } from "./label";
import type { Factor, LayerSample, ModelParts, ScoreInput, ScoreResult } from "./types";
import { RAY_KM } from "./types";

export const MODEL_VERSION = "ray-v1";

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const std = (xs: number[]) => {
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
};
const r1 = (v: number) => Math.round(v);
const LEAD_FACTOR = [1, 0.92, 0.82, 0.72];

/** Smallest angle between two compass bearings. */
export function angleDiff(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

export function scoreSunrise(input: ScoreInput): ScoreResult {
  const usable = input.models.filter((m) => m.ray.length === RAY_KM.length);
  if (!usable.length) throw new Error("no usable model data");

  // A beach faces a half-plane of sea. If the sun rises far off that direction
  // it comes up over the coastline instead of the sea horizon.
  const offAxis = angleDiff(input.sunriseAz, input.facingAz);
  const overLand = offAxis > 85 ? 0.75 : 1;

  const perModel = usable.map((m) => scoreModel(m, input.aod, overLand));
  const pSun = mean(perModel.map((m) => m.pSun));
  const colour = Math.round(mean(perModel.map((m) => m.colour)));

  const spreadC = perModel.length > 1 ? std(perModel.map((m) => m.colour)) : 12;
  const spreadP = perModel.length > 1 ? std(perModel.map((m) => m.pSun)) : 0.15;
  const agreement = clamp(1 - (0.6 * spreadC) / 45 - (0.4 * spreadP) / 0.5);
  const lead = LEAD_FACTOR[Math.min(input.leadDays, LEAD_FACTOR.length - 1)];
  const confidence = clamp(agreement * lead * (perModel.length >= 3 ? 1 : 0.9));

  // Ensemble-mean parts drive explanations and ML features.
  const keys = Object.keys(perModel[0].parts) as (keyof ModelParts)[];
  const parts = Object.fromEntries(keys.map((k) => [k, mean(perModel.map((m) => m.parts[k]))])) as unknown as ModelParts;

  // Mean cloud along the ray (for the cross-section drawing).
  const ray: LayerSample[] = RAY_KM.map((km) => {
    const rows = usable.map((m) => m.ray.find((r) => r.km === km)!);
    return { km, low: r1(mean(rows.map((r) => r.low))), mid: r1(mean(rows.map((r) => r.mid))), high: r1(mean(rows.map((r) => r.high))) };
  });

  // Peak colour window: pre-sunrise if there is a lit cloud canvas, otherwise
  // around the moment the disc appears.
  const min = 60_000;
  const t = input.sunrise.getTime();
  let peakStart: Date;
  let peakEnd: Date;
  if (parts.cloudColour > parts.glow && parts.cloudColour > 0.2) {
    peakStart = new Date(t - 22 * min);
    peakEnd = new Date(t + 4 * min);
  } else if (pSun >= 0.5) {
    peakStart = new Date(t - 8 * min);
    peakEnd = new Date(t + 12 * min);
  } else {
    peakStart = new Date(t - 15 * min);
    peakEnd = new Date(t + 5 * min);
  }
  const roundMin = (d: Date) => new Date(Math.round(d.getTime() / min) * min);

  const factors = explain(parts, ray, input, agreement, perModel.length, offAxis);

  return {
    pSun: Number(pSun.toFixed(3)),
    colour,
    confidence: Number(confidence.toFixed(3)),
    agreement: Number(agreement.toFixed(3)),
    label: labelFor(colour),
    peakStart: roundMin(peakStart),
    peakEnd: roundMin(peakEnd),
    factors,
    layers: {
      ray,
      models: perModel.map((m) => ({ model: m.model, pSun: Number(m.pSun.toFixed(3)), colour: m.colour })),
      aod: input.aod == null ? null : Number(input.aod.toFixed(2)),
    },
    features: {
      model_version: MODEL_VERSION,
      region: input.region,
      month: input.month,
      lead_days: input.leadDays,
      sunrise_az: Number(input.sunriseAz.toFixed(1)),
      off_axis: Number(offAxis.toFixed(1)),
      aod: input.aod,
      dust: input.dust,
      pm25: input.pm25,
      n_models: perModel.length,
      spread_colour: Number(spreadC.toFixed(2)),
      spread_psun: Number(spreadP.toFixed(3)),
      ...Object.fromEntries(keys.map((k) => [k, Number(parts[k].toFixed(3))])),
      ...Object.fromEntries(ray.flatMap((r) => [[`low_${r.km}`, r.low], [`mid_${r.km}`, r.mid], [`high_${r.km}`, r.high]])),
    },
  };
}

function explain(
  p: ModelParts,
  ray: LayerSample[],
  input: ScoreInput,
  agreement: number,
  nModels: number,
  offAxis: number,
): Factor[] {
  const f: Factor[] = [];
  const pct = (v: number) => `${Math.round(v)}%`;

  // 1. Horizon low cloud
  const offshore = ray.filter((r) => r.km >= 25 && r.km <= 150);
  const worst = offshore.reduce((a, b) => (b.low > a.low ? b : a), offshore[0]);
  if (p.lowHorizon < 20) {
    f.push({ key: "horizon", status: "good", text: "Clear horizon: little low cloud out to 150 km", impact: 70 });
  } else if (p.lowHorizon < 45) {
    f.push({ key: "horizon", status: "warn", text: `Patchy low cloud ${worst.km} km offshore (${pct(worst.low)})`, impact: 60 + p.lowHorizon / 2 });
  } else {
    f.push({ key: "horizon", status: "bad", text: `Low cloud bank ${worst.km} km offshore (${pct(worst.low)}) may hide the sun`, impact: 80 + p.lowHorizon / 5 });
  }

  // 2. Canvas
  const hasCanvas = p.highCanvas >= 15 || p.midCanvas >= 12;
  if (p.highCanvas >= 15) {
    if (p.highCanvas > 85) f.push({ key: "canvas-high", status: "warn", text: `Thick high cloud (${pct(p.highCanvas)}) may mute the colours`, impact: 55 });
    else f.push({ key: "canvas-high", status: "good", text: `High cloud overhead to catch colour (${pct(p.highCanvas)})`, impact: 65 + p.highCanvas / 5 });
  }
  if (p.midCanvas >= 12) {
    if (p.midCanvas > 70) f.push({ key: "canvas-mid", status: "bad", text: `Dense mid-level cloud (${pct(p.midCanvas)}) will look grey`, impact: 65 });
    else f.push({ key: "canvas-mid", status: "good", text: `Mid-level cloud to light up (${pct(p.midCanvas)})`, impact: 55 + p.midCanvas / 5 });
  }
  if (!hasCanvas) {
    f.push({ key: "canvas", status: "warn", text: "Mostly clear sky: a clean sunrise, but little cloud colour", impact: 45 });
  }

  // 3. Light path to the canvas
  if (hasCanvas) {
    const lp = Math.min(p.lightPathHigh, p.lightPathMid);
    if (lp < 0.55) f.push({ key: "lightpath", status: "bad", text: "Low cloud 200–400 km east will shade the clouds overhead", impact: 70 });
    else if (lp > 0.8) f.push({ key: "lightpath", status: "good", text: "Clear light path to light the clouds from below", impact: 50 });
  }

  // 4. Overhead
  if (p.lowOverhead > 55) f.push({ key: "overhead", status: "bad", text: `Low cloud over the beach (${pct(p.lowOverhead)}) blocks the view`, impact: 75 });

  // 5. Haze
  const aod = input.aod;
  if (aod != null) {
    const a = aod.toFixed(2);
    if (aod > 0.7) f.push({ key: "haze", status: "bad", text: `Heavy haze (AOD ${a}) will wash out the colours`, impact: 68 });
    else if (aod > 0.45) f.push({ key: "haze", status: "warn", text: `Hazy air (AOD ${a}) mutes the colours`, impact: 50 });
    else if (aod >= 0.15) f.push({ key: "haze", status: "good", text: `Light haze adds warm tones (AOD ${a})`, impact: 30 });
    else f.push({ key: "haze", status: "good", text: "Very clean air: crisp, cooler tones", impact: 25 });
  }

  // 6. Rain / mist
  if (p.precip >= 0.2) f.push({ key: "rain", status: "bad", text: `Rain likely around sunrise (${p.precip.toFixed(1)} mm/h)`, impact: 85 });
  if (p.rh >= 90) f.push({ key: "mist", status: "warn", text: `Humid (${pct(p.rh)}): sea mist likely on the horizon`, impact: 45 });

  // 7. Geometry
  if (offAxis > 85) f.push({ key: "geometry", status: "warn", text: "Sun rises along the coastline, not over open sea", impact: 52 });

  // 8. Agreement
  if (nModels > 1) {
    if (agreement < 0.6) f.push({ key: "agreement", status: "warn", text: "Weather models disagree: check again at 4:30 AM", impact: 58 });
    else if (agreement > 0.85) f.push({ key: "agreement", status: "good", text: `All ${nModels} weather models agree`, impact: 35 });
  }

  return f.sort((a, b) => b.impact - a.impact).slice(0, 6).map((x) => ({ ...x, impact: Math.round(x.impact) }));
}

export * from "./types";
export { labelFor } from "./label";
