/** Minimal Telegram Bot API client (server only). */

export class TelegramError extends Error {
  constructor(
    message: string,
    readonly code: number,
  ) {
    super(message);
  }
  /** The user blocked the bot or deleted the chat: stop messaging them. */
  get gone() {
    return this.code === 403 || (this.code === 400 && /chat not found/i.test(this.message));
  }
}

export interface Telegram {
  call<T = unknown>(method: string, body?: Record<string, unknown>): Promise<T>;
  send(chatId: number, html: string): Promise<void>;
}

export function telegram(token = process.env.TELEGRAM_BOT_TOKEN): Telegram {
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  const call = async <T>(method: string, body: Record<string, unknown> = {}): Promise<T> => {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = (await res.json()) as { ok: boolean; result?: T; description?: string; error_code?: number; parameters?: { retry_after?: number } };
    if (!json.ok) {
      if (json.error_code === 429 && json.parameters?.retry_after) {
        await new Promise((r) => setTimeout(r, (json.parameters!.retry_after! + 1) * 1000));
        return call<T>(method, body);
      }
      throw new TelegramError(json.description ?? `Telegram ${method} failed`, json.error_code ?? res.status);
    }
    return json.result as T;
  };
  return {
    call,
    async send(chatId, html) {
      await call("sendMessage", { chat_id: chatId, text: html, parse_mode: "HTML", link_preview_options: { is_disabled: true } });
    },
  };
}
