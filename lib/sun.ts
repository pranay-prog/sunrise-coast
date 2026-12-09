import * as SunCalc from "suncalc";

export interface SunInfo {
  sunrise: Date;
  /** Civil twilight start (sun 6° below the horizon). */
  civilDawn: Date;
  /** End of morning golden hour (sun 6° above the horizon). */
  goldenEnd: Date;
  /** Sunrise azimuth, degrees clockwise from north. */
  azimuth: number;
}

/** Sun times for the morning of `date` (YYYY-MM-DD, IST) at a location. */
export function sunInfo(date: string, lat: number, lon: number): SunInfo {
  const noon = new Date(`${date}T12:00:00+05:30`);
  const t = SunCalc.getTimes(noon, lat, lon);
  // The sun always rises at these latitudes (8–22° N).
  const sunrise = t.sunrise!;
  // suncalc v2 reports azimuth in degrees, clockwise from north.
  const azimuth = SunCalc.getPosition(sunrise, lat, lon).azimuth;
  return { sunrise, civilDawn: t.dawn!, goldenEnd: t.goldenHourEnd!, azimuth };
}
