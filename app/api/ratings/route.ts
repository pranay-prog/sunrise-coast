import { revalidateTag } from "next/cache";
import { supabase } from "@/lib/supabase";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Body {
  deviceId: string;
  slug: string;
  date: string;
  sunVisible: boolean;
  stars: number;
  photoPath?: string | null;
  colourfulness?: number | null;
}

/** POST /api/ratings — store "sun visible?" + 1–5 colour stars (+ optional photo path). */
export async function POST(request: Request) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return Response.json({ error: "invalid JSON" }, { status: 400 });
  }
  const stars = Math.round(Number(body.stars));
  if (!UUID_RE.test(body.deviceId ?? "") || typeof body.slug !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.date ?? "")
      || typeof body.sunVisible !== "boolean" || !(stars >= 1 && stars <= 5)) {
    return Response.json({ error: "invalid rating" }, { status: 400 });
  }
  const colourfulness = body.colourfulness == null ? null : Math.max(0, Math.min(200, Number(body.colourfulness)));

  const { data, error } = await supabase().rpc("submit_rating", {
    p_device: body.deviceId,
    p_slug: body.slug,
    p_date: body.date,
    p_sun_visible: body.sunVisible,
    p_stars: stars,
    p_photo_path: body.photoPath ?? null,
    p_colourfulness: colourfulness,
  });
  if (error) return Response.json({ error: error.message }, { status: 400 });
  revalidateTag("ratings", "max");
  return Response.json({ id: data });
}
