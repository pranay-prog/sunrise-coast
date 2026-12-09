import type { Factor, ScoreLabel, ScoreLayers } from "./scoring/types";
import type { Region } from "./spots-data";

/** One spot's forecast for one morning, as the UI consumes it. */
export interface SpotScore {
  slug: string;
  name: string;
  region: Region;
  state: string;
  lat: number;
  lon: number;
  coast_order: number;
  facing_az: number;
  target_date: string;
  lead_days: number;
  sunrise: string;
  sunrise_az: number;
  civil_dawn: string;
  p_sun: number;
  colour: number;
  confidence: number;
  agreement: number;
  peak_start: string;
  peak_end: string;
  label: ScoreLabel;
  run_time: string;
}

export interface SpotScoreDetail extends SpotScore {
  factors: Factor[];
  layers: ScoreLayers;
}

export interface SpotRating {
  date: string;
  sun_visible: boolean;
  stars: number;
  photo_path: string | null;
  colourfulness: number | null;
  created_at: string;
}

export interface NearResult {
  slug: string;
  name: string;
  region: Region;
  state: string;
  lat: number;
  lon: number;
  distance_km: number;
  colour: number;
  p_sun: number;
  confidence: number;
  label: ScoreLabel;
  sunrise: string;
  peak_start: string;
  peak_end: string;
}

export interface AccuracySummary {
  ratings: number;
  matched: number;
  brier: number | null;
  hit_rate: number | null;
  colour_mae: number | null;
  by_region: Partial<Record<Region, number>>;
}
