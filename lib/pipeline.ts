/**
 * Forecast pipeline: spots → sample points along each sunrise ray →
 * batched Open-Meteo fetch → per-model ray scoring → ensemble rows.
 */
import { destination, snap, type LatLon } from "./geo";
import { fetchAir, fetchWeather, MODELS, valueAt, type PointAir, type PointWeather } from "./openmeteo";
import { MODEL_VERSION, scoreSunrise, RAY_KM, type ModelSample, type ScoreResult } from "./scoring";
import type { Spot } from "./spots-data";
import { sunInfo, type SunInfo } from "./sun";
import { addDays, monthOf, nextSunriseDate } from "./time";

const WEATHER_GRID = 0.2; // ° — close to the models' native resolution
const AIR_GRID = 0.4; // ° — CAMS global resolution

export interface ScoreRow {
  spot_id: number;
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
  label: string;
  factors: ScoreResult["factors"];
  layers: ScoreResult["layers"];
  features: ScoreResult["features"];
  model_version: string;
}

const key = (p: LatLon) => `${p.lat},${p.lon}`;

class PointSet {
  private index = new Map<string, number>();
  readonly points: LatLon[] = [];
  add(p: LatLon): number {
    const k = key(p);
    let i = this.index.get(k);
    if (i == null) {
      i = this.points.length;
      this.points.push(p);
      this.index.set(k, i);
    }
    return i;
  }
}

interface SpotPlan {
  spot: Spot;
  rayIdx: number[];
  airIdx: number[];
}

export async function runPipeline(spots: Spot[], now: Date, days = 3, log: (m: string) => void = () => {}): Promise<ScoreRow[]> {
  const first = nextSunriseDate(now);
  const dates = Array.from({ length: days }, (_, i) => addDays(first, i));

  const wx = new PointSet();
  const air = new PointSet();
  const plans: SpotPlan[] = spots.map((spot) => {
    // The sunrise azimuth drifts < 0.5°/day, so one ray per spot serves all days.
    const az = sunInfo(dates[0], spot.lat, spot.lon).azimuth;
    const rayIdx = RAY_KM.map((km) => wx.add(snap(destination(spot, az, km), WEATHER_GRID)));
    const airIdx = [0, 100].map((km) => air.add(snap(destination(spot, az, km), AIR_GRID)));
    return { spot, rayIdx, airIdx };
  });

  log(`fetching weather for ${wx.points.length} points, air for ${air.points.length}`);
  // Today's date is index 0 in Open-Meteo's output; ask for enough days to cover the last target.
  const forecastDays = days + 1;
  const weather = await fetchWeather(wx.points, forecastDays);
  const airData = await fetchAir(air.points, forecastDays);

  const rows: ScoreRow[] = [];
  for (const plan of plans) {
    for (const [lead, date] of dates.entries()) {
      const sun = sunInfo(date, plan.spot.lat, plan.spot.lon);
      try {
        const result = scoreFor(plan, sun, lead, date, weather, airData);
        rows.push(toRow(plan.spot, date, lead, sun, result));
      } catch (e) {
        log(`skip ${plan.spot.slug} ${date}: ${(e as Error).message}`);
      }
    }
  }
  return rows;
}

function scoreFor(plan: SpotPlan, sun: SunInfo, lead: number, date: string, weather: PointWeather[], airData: PointAir[]): ScoreResult {
  const at = sun.sunrise;
  const beach = weather[plan.rayIdx[0]];

  const models: ModelSample[] = [];
  for (const model of MODELS) {
    const ray = RAY_KM.map((km, i) => {
      const w = weather[plan.rayIdx[i]];
      const m = w.models[model];
      return {
        km,
        low: valueAt(w.time, m.cloud_cover_low, at),
        mid: valueAt(w.time, m.cloud_cover_mid, at),
        high: valueAt(w.time, m.cloud_cover_high, at),
      };
    });
    if (ray.some((r) => r.low == null || r.mid == null || r.high == null)) continue;
    models.push({
      model,
      ray: ray.map((r) => ({ km: r.km, low: r.low!, mid: r.mid!, high: r.high! })),
      rh: valueAt(beach.time, beach.models[model].relative_humidity_2m, at) ?? 75,
      precip: valueAt(beach.time, beach.models[model].precipitation, at) ?? 0,
    });
  }

  const airVals = (k: "aod" | "dust" | "pm25") => {
    const vs = plan.airIdx.map((i) => valueAt(airData[i].time, airData[i][k], at)).filter((v): v is number => v != null);
    return vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : null;
  };

  return scoreSunrise({
    region: plan.spot.region,
    facingAz: plan.spot.facingAz,
    sunriseAz: sun.azimuth,
    sunrise: sun.sunrise,
    leadDays: lead,
    month: monthOf(date),
    models,
    aod: airVals("aod"),
    dust: airVals("dust"),
    pm25: airVals("pm25"),
  });
}

function toRow(spot: Spot, date: string, lead: number, sun: SunInfo, r: ScoreResult): ScoreRow {
  return {
    spot_id: spot.id,
    target_date: date,
    lead_days: lead,
    sunrise: sun.sunrise.toISOString(),
    sunrise_az: Number(sun.azimuth.toFixed(1)),
    civil_dawn: sun.civilDawn.toISOString(),
    p_sun: r.pSun,
    colour: r.colour,
    confidence: r.confidence,
    agreement: r.agreement,
    peak_start: r.peakStart.toISOString(),
    peak_end: r.peakEnd.toISOString(),
    label: r.label,
    factors: r.factors,
    layers: r.layers,
    features: r.features,
    model_version: MODEL_VERSION,
  };
}
