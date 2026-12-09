import { supabase } from "@/lib/supabase";

interface Body {
  spots: string[];
  threshold: number;
  morningUpdate: boolean;
}

/** POST /api/alerts — start a Telegram subscription; returns a one-hour link token. */
export async function POST(request: Request) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return Response.json({ error: "invalid JSON" }, { status: 400 });
  }
  if (!Array.isArray(body.spots) || !body.spots.every((s) => typeof s === "string" && /^[a-z0-9-]{2,40}$/.test(s))) {
    return Response.json({ error: "invalid spots" }, { status: 400 });
  }
  const { data, error } = await supabase().rpc("alert_create_pending", {
    p_spots: [...new Set(body.spots)],
    p_threshold: Number(body.threshold),
    p_morning_update: body.morningUpdate !== false,
  });
  if (error) return Response.json({ error: error.message }, { status: 400 });

  const bot = process.env.NEXT_PUBLIC_TELEGRAM_BOT?.replace(/^@/, "");
  const token = data as string;
  return Response.json({ token, url: bot ? `https://t.me/${bot}?start=${token}` : null });
}
