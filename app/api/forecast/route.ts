import { getForecast } from "@/lib/data";
import { nextSunriseDate } from "@/lib/time";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** GET /api/forecast?date=YYYY-MM-DD — every spot's score for one morning. */
export async function GET(request: Request) {
  const param = new URL(request.url).searchParams.get("date");
  if (param && !DATE_RE.test(param)) return Response.json({ error: "date must be YYYY-MM-DD" }, { status: 400 });
  const date = param ?? nextSunriseDate(new Date());
  const spots = await getForecast(date);
  return Response.json({ date, spots });
}
