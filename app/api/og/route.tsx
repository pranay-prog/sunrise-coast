import { ImageResponse } from "next/og";
import { getSpotForecast } from "@/lib/data";
import { skyStops } from "@/lib/palette";
import { SPOTS_BY_SLUG } from "@/lib/spots-data";
import { formatTime, nextSunriseDate, shortDay } from "@/lib/time";

/** GET /api/og?spot=puri — 1200×630 share card for WhatsApp / Instagram stories. */
export async function GET(request: Request) {
  const slug = new URL(request.url).searchParams.get("spot") ?? "";
  const spot = SPOTS_BY_SLUG.get(slug);
  if (!spot) return new Response("unknown spot", { status: 404 });

  const days = await getSpotForecast(slug, nextSunriseDate(new Date()));
  const d = days[0];
  const score = d?.colour ?? 0;
  const [a, b, c, e] = skyStops(score);

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 64, color: "white", background: `linear-gradient(180deg, ${a} 0%, ${b} 40%, ${c} 72%, ${e} 100%)`, fontFamily: "serif", position: "relative" }}>
        <div style={{ position: "absolute", left: 760, top: 360, width: 360, height: 360, borderRadius: 999, background: "radial-gradient(circle, #fff4d6 0%, #ffd27a 22%, transparent 65%)", display: "flex" }} />
        <div style={{ display: "flex", fontSize: 30, opacity: 0.85, letterSpacing: 2 }}>SUNRISE COAST · {d ? shortDay(d.target_date).toUpperCase() : ""}</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 68 }}>{spot.name}</div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 28 }}>
            <div style={{ display: "flex", fontSize: 220, lineHeight: 1 }}>{d ? String(score) : "–"}</div>
            <div style={{ display: "flex", flexDirection: "column", marginBottom: 34, fontSize: 40 }}>
              <div style={{ display: "flex" }}>{d?.label ?? "No forecast yet"}</div>
              {d && <div style={{ display: "flex", fontSize: 30, opacity: 0.85 }}>{`Sun visible ${Math.round(d.p_sun * 100)}% · sunrise ${formatTime(d.sunrise)}`}</div>}
            </div>
          </div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
