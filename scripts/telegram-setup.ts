/**
 * One-time bot setup after deploying: registers the webhook and the command menu.
 *   npm run telegram:setup
 * Needs TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET and an https NEXT_PUBLIC_SITE_URL.
 */
import { publicSiteUrl } from "../lib/alert-store";
import { telegram } from "../lib/telegram";

async function main() {
  const tg = telegram();
  const site = publicSiteUrl();
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!site) throw new Error("Set NEXT_PUBLIC_SITE_URL to your https deployment URL first");
  if (!secret || !/^[A-Za-z0-9_-]{16,256}$/.test(secret)) throw new Error("TELEGRAM_WEBHOOK_SECRET must be 16+ chars of A-Z a-z 0-9 _ -");

  const me = await tg.call<{ username: string }>("getMe");
  await tg.call("setWebhook", { url: `${site}/api/telegram`, secret_token: secret, allowed_updates: ["message"], drop_pending_updates: true });
  await tg.call("setMyCommands", {
    commands: [
      { command: "best", description: "Tomorrow's best sunrise spots" },
      { command: "status", description: "Your alert settings" },
      { command: "stop", description: "Turn alerts off" },
    ],
  });
  await tg.call("setMyDescription", { description: "Tells you the evening before when a sunrise on India's east coast is worth waking up for." });
  console.log(`@${me.username}: webhook set to ${site}/api/telegram`);
  console.log(`Set NEXT_PUBLIC_TELEGRAM_BOT=${me.username} in the app's environment.`);
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
