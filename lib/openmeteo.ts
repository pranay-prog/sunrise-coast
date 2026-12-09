import type { LatLon } from "./geo";

/**
 * Open-Meteo client. The free API is for non-commercial use; a paid plan
 * (and `customer-api.open-meteo.com` + apikey) is needed if you ever charge.
 */
export const MODELS = ["ecmwf_ifs025", "gfs_seamless", "icon_seamless"] as const;
export type ModelId = (typeof MODELS)[number];

export const MODEL_LABEL: Record<ModelId, string> = {
  ecmwf_ifs025: "ECMWF",
  gfs_seamless: "GFS",
  icon_seamless: "ICON",
};

const WEATHER_VARS = ["cloud_cover_low", "cloud_cover_mid", "cloud_cover_high", "relative_humidity_2m", "precipitation", "visibility"] as const;
type WeatherVar = (typeof WEATHER_VARS)[number];

export type Series = (number | null)[];

export interface PointWeather {
  /** Local IST timestamps "YYYY-MM-DDTHH:00". */
  time: string[];
  models: Record<ModelId, Record<WeatherVar, Series>>;
}

export interface PointAir {
  time: string[];
  aod: Series;
  dust: Series;
  pm25: Series;
}

const BATCH = 60;

async function getJson(url: string, attempt = 0): Promise<unknown> {
  const res = await fetch(url, { headers: { "User-Agent": "sunrise-coast/0.1 (non-commercial)" } });
  if (res.status === 429 && attempt < 4) {
    // Minutely limit: back off and retry.
    await new Promise((r) => setTimeout(r, 15_000 * (attempt + 1)));
    return getJson(url, attempt + 1);
  }
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

function coordParams(points: LatLon[]): string {
  const lat = points.map((p) => p.lat.toFixed(3)).join(",");
  const lon = points.map((p) => p.lon.toFixed(3)).join(",");
  return `latitude=${lat}&longitude=${lon}`;
}

function asArray<T>(j: unknown): T[] {
  return (Array.isArray(j) ? j : [j]) as T[];
}

interface RawLocation {
  hourly: Record<string, (number | null)[] | string[]>;
}

export async function fetchWeather(points: LatLon[], days = 4): Promise<PointWeather[]> {
  const out: PointWeather[] = [];
  for (let i = 0; i < points.length; i += BATCH) {
    const chunk = points.slice(i, i + BATCH);
    const url =
      `https://api.open-meteo.com/v1/forecast?${coordParams(chunk)}` +
      `&hourly=${WEATHER_VARS.join(",")}&models=${MODELS.join(",")}` +
      `&timezone=Asia%2FKolkata&forecast_days=${days}`;
    const locs = asArray<RawLocation>(await getJson(url));
    for (const loc of locs) {
      const h = loc.hourly;
      const models = {} as PointWeather["models"];
      for (const m of MODELS) {
        const vars = {} as Record<WeatherVar, Series>;
        for (const v of WEATHER_VARS) vars[v] = (h[`${v}_${m}`] as Series | undefined) ?? [];
        models[m] = vars;
      }
      out.push({ time: h.time as string[], models });
    }
  }
  return out;
}

export async function fetchAir(points: LatLon[], days = 4): Promise<PointAir[]> {
  const out: PointAir[] = [];
  for (let i = 0; i < points.length; i += BATCH) {
    const chunk = points.slice(i, i + BATCH);
    const url =
      `https://air-quality-api.open-meteo.com/v1/air-quality?${coordParams(chunk)}` +
      `&hourly=aerosol_optical_depth,dust,pm2_5&timezone=Asia%2FKolkata&forecast_days=${days}`;
    const locs = asArray<RawLocation>(await getJson(url));
    for (const loc of locs) {
      const h = loc.hourly;
      out.push({
        time: h.time as string[],
        aod: (h.aerosol_optical_depth as Series) ?? [],
        dust: (h.dust as Series) ?? [],
        pm25: (h.pm2_5 as Series) ?? [],
      });
    }
  }
  return out;
}

/**
 * Value of an hourly series at an instant, linearly interpolated between the
 * surrounding hours. `time` holds IST wall-clock strings.
 */
export function valueAt(time: string[], series: Series, at: Date): number | null {
  if (!time.length || !series.length) return null;
  // Convert the instant to IST wall clock as a fractional hour index.
  const t0 = Date.parse(`${time[0]}:00+05:30`);
  const idx = (at.getTime() - t0) / 3_600_000;
  const i = Math.floor(idx);
  if (i < 0 || i + 1 >= series.length) return series[Math.max(0, Math.min(series.length - 1, i))] ?? null;
  const a = series[i];
  const b = series[i + 1];
  if (a == null) return b ?? null;
  if (b == null) return a;
  const f = idx - i;
  return a + (b - a) * f;
}
