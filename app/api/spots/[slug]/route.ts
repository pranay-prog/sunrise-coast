import { getSpotForecast, getSpotRatings } from "@/lib/data";
import { SPOTS_BY_SLUG } from "@/lib/spots-data";
import { nextSunriseDate } from "@/lib/time";

/** GET /api/spots/{slug} — 3-day detail with layer breakdown and recent ratings. */
export async function GET(_request: Request, ctx: RouteContext<"/api/spots/[slug]">) {
  const { slug } = await ctx.params;
  const spot = SPOTS_BY_SLUG.get(slug);
  if (!spot) return Response.json({ error: "unknown spot" }, { status: 404 });
  const [days, ratings] = await Promise.all([getSpotForecast(slug, nextSunriseDate(new Date())), getSpotRatings(slug)]);
  return Response.json({ spot, days, ratings });
}
