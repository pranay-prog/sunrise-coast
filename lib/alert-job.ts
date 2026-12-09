/**
 * The alert run, shared by `npm run alerts` and the scheduled Supabase job.
 * Data access goes through key-protected RPCs, so any Supabase client works.
 */
import { composeEvening, composeMorning, type AlertScore, type EveningPayload, type Subscription } from "./alerts";
import { TelegramError, type Telegram } from "./telegram";
import { istHour, nextSunriseDate } from "./time";

export type AlertMode = "evening" | "morning";

interface LogRow {
  chat_id: number;
  kind: AlertMode;
  payload: EveningPayload | { text: string | null };
  sent: boolean;
}

export interface AlertJobStore {
  subscriptions(): Promise<Subscription[]>;
  scores(date: string): Promise<AlertScore[]>;
  log(date: string): Promise<LogRow[]>;
  record(chatId: number, date: string, kind: AlertMode, payload: unknown, sent: boolean): Promise<void>;
  unsubscribe(chatId: number): Promise<boolean>;
}

/** Just the parts of a Supabase client this needs (keeps Deno and Node builds free of type imports). */
interface MinimalClient {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string } | null }>;
  from(table: string): {
    select(cols: string): {
      eq(col: string, v: string): { order(col: string, o: { ascending: boolean }): PromiseLike<{ data: unknown; error: { message: string } | null }> };
    };
  };
}

export function alertJobStore(client: MinimalClient, key: string): AlertJobStore {
  const rpc = async <T>(fn: string, args: Record<string, unknown>): Promise<T> => {
    const { data, error } = await client.rpc(fn, { p_key: key, ...args });
    if (error) throw new Error(`${fn}: ${error.message}`);
    return data as T;
  };
  return {
    subscriptions: () => rpc("alert_subscriptions", {}),
    log: (date) => rpc("alert_log_get", { p_date: date }),
    record: (chatId, date, kind, payload, sent) => rpc("alert_record", { p_chat_id: chatId, p_date: date, p_kind: kind, p_payload: payload, p_sent: sent }),
    unsubscribe: (chatId) => rpc("alert_unsubscribe", { p_chat_id: chatId }),
    async scores(date) {
      const { data, error } = await client.from("latest_scores").select("slug,name,colour,label,p_sun,sunrise,peak_start").eq("target_date", date).order("colour", { ascending: false });
      if (error) throw new Error(error.message);
      return (data ?? []) as AlertScore[];
    },
  };
}

/** Which alert (if any) belongs to this moment: evening 6–11 PM IST, morning 3–6 AM IST. */
export function alertModeAt(now: Date): AlertMode | null {
  const h = istHour(now);
  if (h >= 18 && h < 23) return "evening";
  if (h >= 3 && h < 6) return "morning";
  return null;
}

export async function runAlerts(opts: {
  store: AlertJobStore;
  tg: Telegram | null; // null = dry run
  site: string | null;
  mode: AlertMode;
  now?: Date;
  log?: (msg: string) => void;
}): Promise<{ subscribers: number; sent: number }> {
  const { store, tg, site, mode, now = new Date(), log = () => {} } = opts;
  const date = nextSunriseDate(now);
  const [subs, scores, history] = await Promise.all([store.subscriptions(), store.scores(date), store.log(date)]);
  if (!scores.length) throw new Error(`no scores for ${date}; run the refresh first`);
  const done = new Set(history.filter((l) => l.kind === mode).map((l) => l.chat_id));
  const evenings = new Map(history.filter((l) => l.kind === "evening").map((l) => [l.chat_id, l.payload as EveningPayload]));
  log(`${mode} alerts for ${date}: ${subs.length} subscribers, ${done.size} already handled`);

  let sent = 0;
  for (const sub of subs) {
    if (done.has(sub.chat_id)) continue; // at most one message of each kind per chat per morning
    let text: string | null;
    let payload: unknown;
    if (mode === "evening") {
      ({ text, payload } = composeEvening(sub, scores, date, site));
    } else {
      text = composeMorning(sub, scores, evenings.get(sub.chat_id) ?? null, site);
      payload = { text };
    }
    if (!tg) {
      log(`\n── chat ${sub.chat_id} ──\n${text ?? "(nothing to send)"}`);
      continue;
    }
    try {
      if (text) {
        await tg.send(sub.chat_id, text);
        sent++;
      }
      await store.record(sub.chat_id, date, mode, payload, Boolean(text));
    } catch (e) {
      if (e instanceof TelegramError && e.gone) {
        log(`chat ${sub.chat_id} blocked the bot: unsubscribing`);
        await store.unsubscribe(sub.chat_id);
      } else {
        log(`chat ${sub.chat_id}: ${(e as Error).message}`);
      }
    }
    await new Promise((r) => setTimeout(r, 40)); // stay well under Telegram's 30 msg/s
  }
  return { subscribers: subs.length, sent };
}
