import { timingSafeEqual } from "node:crypto";
import { botStore, publicSiteUrl } from "@/lib/alert-store";
import { telegram } from "@/lib/telegram";
import { handleUpdate, type TgUpdate } from "@/lib/telegram-bot";

function sameSecret(a: string | null, b: string | undefined): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/** POST /api/telegram — Telegram webhook (registered by `npm run telegram:setup`). */
export async function POST(request: Request) {
  if (!sameSecret(request.headers.get("x-telegram-bot-api-secret-token"), process.env.TELEGRAM_WEBHOOK_SECRET)) {
    return new Response("forbidden", { status: 403 });
  }
  try {
    const update = (await request.json()) as TgUpdate;
    await handleUpdate(update, telegram(), botStore, publicSiteUrl());
  } catch (e) {
    // Always 200 so Telegram doesn't retry the same update forever.
    console.error("telegram webhook:", e);
  }
  return Response.json({ ok: true });
}
