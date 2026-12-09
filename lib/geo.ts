export const EARTH_RADIUS_KM = 6371;
const toRad = (d: number) => (d * Math.PI) / 180;
const toDeg = (r: number) => (r * 180) / Math.PI;

export interface LatLon {
  lat: number;
  lon: number;
}

/** Point reached by travelling `distKm` from `from` on initial bearing `bearingDeg`. */
export function destination(from: LatLon, bearingDeg: number, distKm: number): LatLon {
  const δ = distKm / EARTH_RADIUS_KM;
  const θ = toRad(bearingDeg);
  const φ1 = toRad(from.lat);
  const λ1 = toRad(from.lon);
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
  const λ2 = λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2));
  return { lat: toDeg(φ2), lon: ((toDeg(λ2) + 540) % 360) - 180 };
}

export function haversineKm(a: LatLon, b: LatLon): number {
  const dφ = toRad(b.lat - a.lat);
  const dλ = toRad(b.lon - a.lon);
  const h = Math.sin(dφ / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dλ / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Height (km) above the sea surface of a horizontal line of sight from an
 * observer at sea level, `distKm` away — i.e. Earth's curvature drop.
 * Used to work out which cloud layers a sunrise ray actually passes through.
 */
export function curvatureDropKm(distKm: number): number {
  return (distKm * distKm) / (2 * EARTH_RADIUS_KM);
}

/** Snap to a grid (degrees) so nearby sample points share one forecast cell. */
export function snap(p: LatLon, step: number): LatLon {
  const r = (v: number) => Math.round(v / step) * step;
  return { lat: Number(r(p.lat).toFixed(3)), lon: Number(r(p.lon).toFixed(3)) };
}
