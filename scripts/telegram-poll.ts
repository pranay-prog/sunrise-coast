/**
 * Local development: answer bot commands by long polling instead of a webhook.
 *   npm run telegram:poll
 * This removes any webhook; run `npm run telegram:setup` again after deploying.
 */
import { botStore, publicSiteUrl } from "../lib/alert-store";
import { telegram } from "../lib/telegram";
import { handleUpdate, type TgUpdate } from "../lib/telegram-bot";

async function main() {
  const tg = telegram();
  const me = await tg.call<{ username: string }>("getMe");
  await tg.call("deleteWebhook", { drop_pending_updates: false });
  console.log(`polling as @${me.username} (Ctrl+C to stop)`);
  let offset = 0;
  for (;;) {
    try {
      const updates = await tg.call<TgUpdate[]>("getUpdates", { offset, timeout: 30, allowed_updates: ["message"] });
      for (const u of updates) {
        offset = u.update_id + 1;
        console.log(`← ${u.message?.chat.id}: ${u.message?.text}`);
        await handleUpdate(u, tg, botStore, publicSiteUrl()).catch((e) => console.error(e));
      }
    } catch (e) {
      console.error((e as Error).message);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}

main();
