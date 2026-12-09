/** Server-side data access for the bot and the alert job (key-protected RPCs). */
import type { AlertScore } from "./alerts";
import type { BotStore } from "./telegram-bot";
import { supabase } from "./supabase";

function serverKey(): string {
  const k = process.env.INGEST_KEY;
  if (!k) throw new Error("INGEST_KEY is not set");
  return k;
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data as T;
}

/** Public site URL for links in messages; null when running on localhost (links would be useless on a phone). */
export function publicSiteUrl(): string | null {
  const url =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");
  return url.startsWith("https://") ? url.replace(/\/$/, "") : null;
}

export async function scoresFor(date: string): Promise<AlertScore[]> {
  const { data, error } = await supabase()
    .from("latest_scores")
    .select("slug,name,colour,label,p_sun,sunrise,peak_start")
    .eq("target_date", date)
    .order("colour", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as AlertScore[];
}

export const botStore: BotStore = {
  link: (token, chatId) => rpc("alert_link", { p_key: serverKey(), p_token: token, p_chat_id: chatId }),
  status: (chatId) => rpc("alert_status", { p_key: serverKey(), p_chat_id: chatId }),
  unsubscribe: (chatId) => rpc("alert_unsubscribe", { p_key: serverKey(), p_chat_id: chatId }),
  best: (date) => scoresFor(date),
};
