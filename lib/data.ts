import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "./supabase";
import type { AccuracySummary, NearResult, SpotRating, SpotScore, SpotScoreDetail } from "./types";

/**
 * Server-side reads. Scores change twice a day, so cache for 10 minutes and
 * refresh in the background.
 */
const SUMMARY_COLS =
  "slug,name,region,state,lat,lon,coast_order,facing_az,target_date,lead_days,sunrise,sunrise_az,civil_dawn,p_sun,colour,confidence,agreement,peak_start,peak_end,label,run_time";

export async function getForecast(date: string): Promise<SpotScore[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 600, expire: 3600 });
  cacheTag("scores");
  const { data, error } = await supabase()
    .from("latest_scores")
    .select(SUMMARY_COLS)
    .eq("target_date", date)
    .order("coast_order");
  if (error) throw new Error(error.message);
  return (data ?? []) as SpotScore[];
}

export async function getSpotForecast(slug: string, fromDate: string): Promise<SpotScoreDetail[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 600, expire: 3600 });
  cacheTag("scores");
  const { data, error } = await supabase()
    .from("latest_scores")
    .select(`${SUMMARY_COLS},factors,layers`)
    .eq("slug", slug)
    .gte("target_date", fromDate)
    .order("target_date")
    .limit(3);
  if (error) throw new Error(error.message);
  return (data ?? []) as SpotScoreDetail[];
}

export async function getSpotRatings(slug: string): Promise<SpotRating[]> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 120, expire: 3600 });
  cacheTag("ratings");
  const { data, error } = await supabase().rpc("spot_ratings", { p_slug: slug, p_limit: 12 });
  if (error) throw new Error(error.message);
  return (data ?? []) as SpotRating[];
}

export async function getAccuracy(): Promise<AccuracySummary> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 7200 });
  cacheTag("ratings");
  const { data, error } = await supabase().rpc("accuracy_summary");
  if (error) throw new Error(error.message);
  return data as AccuracySummary;
}

export async function getBestNear(lat: number, lon: number, radiusKm: number, date: string): Promise<NearResult[]> {
  const { data, error } = await supabase().rpc("best_near", { p_lat: lat, p_lon: lon, p_radius_km: radiusKm, p_date: date });
  if (error) throw new Error(error.message);
  return (data ?? []) as NearResult[];
}
