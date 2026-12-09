import { getBestNear } from "@/lib/data";
import { nextSunriseDate } from "@/lib/time";

/** GET /api/best-near?lat=&lon=&radius_km=&date= — "Where should I go?" */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const lat = Number(q.get("lat"));
  const lon = Number(q.get("lon"));
  const radius = Math.min(Math.max(Number(q.get("radius_km") ?? 100), 5), 600);
  const date = q.get("date") ?? nextSunriseDate(new Date());
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return Response.json({ error: "lat and lon are required" }, { status: 400 });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return Response.json({ error: "date must be YYYY-MM-DD" }, { status: 400 });
  const results = await getBestNear(lat, lon, radius, date);
  return Response.json({ date, radius_km: radius, results });
}
