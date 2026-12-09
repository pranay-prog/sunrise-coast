import type { ModelId } from "../openmeteo";
import type { Region } from "../spots-data";

/** Distances (km) sampled along the sunrise direction. 0 = overhead. */
export const RAY_KM = [0, 25, 50, 100, 150, 200, 300, 400] as const;
export type RayKm = (typeof RAY_KM)[number];

/** Cloud cover (0–100 %) at one point along the ray. */
export interface LayerSample {
  km: number;
  low: number;
  mid: number;
  high: number;
}

export interface ModelSample {
  model: ModelId;
  ray: LayerSample[];
  /** Relative humidity at the beach, %. */
  rh: number;
  /** Precipitation at the beach, mm/h. */
  precip: number;
}

export interface ScoreInput {
  region: Region;
  facingAz: number;
  sunriseAz: number;
  sunrise: Date;
  leadDays: number;
  month: number;
  models: ModelSample[];
  aod: number | null;
  dust: number | null;
  pm25: number | null;
}

export type FactorStatus = "good" | "warn" | "bad";

export interface Factor {
  key: string;
  status: FactorStatus;
  text: string;
  /** Rough importance, used to sort the "why" list. */
  impact: number;
}

export type ScoreLabel = "Poor" | "Fair" | "Good" | "Great" | "Epic";

export interface ModelScore {
  model: ModelId;
  pSun: number;
  colour: number;
  parts: ModelParts;
}

/** Intermediate quantities of the ray model, kept for explanations and ML features. */
export interface ModelParts {
  /** Weighted low cloud (%) where the sunrise line of sight crosses the low layer (25–150 km). */
  lowHorizon: number;
  /** Weighted mid cloud (%) where the line of sight crosses the mid layer (150–300 km). */
  midHorizon: number;
  highHorizon: number;
  /** Low cloud right over the beach (%): fog / stratus. */
  lowOverhead: number;
  /** "Canvas" cloud overhead and toward the sun (0–100 km), %. */
  highCanvas: number;
  midCanvas: number;
  /** Share of light reaching the high / mid canvas past low cloud near the tangent point (0–1). */
  lightPathHigh: number;
  lightPathMid: number;
  clearPath: number;
  cloudColour: number;
  glow: number;
  rh: number;
  precip: number;
}

export interface ScoreLayers {
  ray: LayerSample[];
  models: { model: ModelId; pSun: number; colour: number }[];
  aod: number | null;
}

export interface ScoreResult {
  pSun: number;
  colour: number;
  confidence: number;
  agreement: number;
  label: ScoreLabel;
  peakStart: Date;
  peakEnd: Date;
  factors: Factor[];
  layers: ScoreLayers;
  features: Record<string, number | string | null>;
}
