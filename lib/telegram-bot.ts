/**
 * Bot commands. Shared by the webhook route (production) and
 * scripts/telegram-poll.ts (local development).
 *
 *   /start <token>  link the chat to the subscription made in the app
 *   /status         show current settings
 *   /best           tomorrow's top 5 on the coast
 *   /stop           unsubscribe
 */
import { describeSubscription } from "./alerts";
import { SPOTS_BY_SLUG } from "./spots-data";
import type { Telegram } from "./telegram";
import { formatTime, nextSunriseDate, shortDay } from "./time";

export interface TgUpdate {
  update_id: number;
  message?: { chat: { id: number; type: string }; text?: string; from?: { first_name?: string } };
}

type SubInfo = { spots: string[]; threshold: number; morning_update: boolean } | null;

/** Data access the bot needs; injected so it can be tested without Supabase. */
export interface BotStore {
  link(token: string, chatId: number): Promise<SubInfo>;
  status(chatId: number): Promise<SubInfo>;
  unsubscribe(chatId: number): Promise<boolean>;
  best(date: string): Promise<{ slug: string; name: string; colour: number; label: string; sunrise: string }[]>;
}

const names = (slugs: string[]) => slugs.map((s) => SPOTS_BY_SLUG.get(s)?.name ?? s);
const TOKEN_RE = /^[0-9a-f]{24}$/;

export async function handleUpdate(update: TgUpdate, tg: Telegram, store: BotStore, site: string | null, now = new Date()): Promise<void> {
  const msg = update.message;
  if (!msg?.text || msg.chat.type !== "private") return;
  const chatId = msg.chat.id;
  const [cmd, arg] = msg.text.trim().split(/\s+/, 2);
  const command = cmd.toLowerCase().replace(/@.*$/, "");
  const appLink = site ? `\n\nSet up or change alerts: ${site}/alerts` : "";

  switch (command) {
    case "/start": {
      if (arg && TOKEN_RE.test(arg)) {
        const sub = await store.link(arg, chatId);
        if (sub) {
          await tg.send(
            chatId,
            `✅ <b>Alerts are on.</b>\n\nYou'll hear from me around 9 PM for ${describeSubscription(names(sub.spots), sub.threshold, sub.morning_update)}.\n\nNo message means it's not worth the alarm.\n/status · /best · /stop`,
          );
        } else {
          await tg.send(chatId, `That link has expired (links last one hour). Open the app and tap "Connect Telegram" again.${appLink}`);
        }
        return;
      }
      await tg.send(chatId, `🌅 <b>Sunrise Coast</b>\nI tell you the evening before when a sunrise on India's east coast is worth waking up for.\n\n/best shows tomorrow's top spots.${appLink}`);
      return;
    }
    case "/status": {
      const sub = await store.status(chatId);
      await tg.send(chatId, sub ? `Your alerts: ${describeSubscription(names(sub.spots), sub.threshold, sub.morning_update)}.${appLink}` : `You have no alerts set up.${appLink}`);
      return;
    }
    case "/stop": {
      const was = await store.unsubscribe(chatId);
      await tg.send(chatId, was ? "Alerts are off. Send /start any time to see what's good." : "You weren't subscribed.");
      return;
    }
    case "/best": {
      const date = nextSunriseDate(now);
      const top = (await store.best(date)).slice(0, 5);
      if (!top.length) {
        await tg.send(chatId, "No forecast yet. Try again after 9 PM.");
        return;
      }
      const lines = top.map((s, i) => `${i + 1}. <b>${s.name}</b> ${s.colour} · ${s.label} · ${formatTime(s.sunrise)}`);
      await tg.send(chatId, `🌅 <b>Best on the coast · ${shortDay(date)}</b>\n\n${lines.join("\n")}`);
      return;
    }
    default:
      await tg.send(chatId, `I know /best, /status and /stop.${appLink}`);
  }
}
