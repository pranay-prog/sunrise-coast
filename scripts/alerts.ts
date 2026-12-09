/**
 * Send alerts by hand. The scheduled Supabase job already does this after each
 * refresh (see supabase/functions/sunrise-refresh); use this for testing.
 *
 *   npm run alerts -- --dry                # print tonight's messages, send nothing
 *   npm run alerts -- --mode evening       # send (needs TELEGRAM_BOT_TOKEN)
 *
 * Needs NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, INGEST_KEY.
 */
import { publicSiteUrl } from "../lib/alert-store";
import { alertJobStore, alertModeAt, runAlerts, type AlertMode } from "../lib/alert-job";
import { supabase } from "../lib/supabase";
import { telegram } from "../lib/telegram";

async function main() {
  const dry = process.argv.includes("--dry");
  const modeArg = process.argv[process.argv.indexOf("--mode") + 1];
  const mode: AlertMode | null = modeArg === "evening" || modeArg === "morning" ? modeArg : (alertModeAt(new Date()) ?? (dry ? "evening" : null));
  if (!mode) {
    console.log("Not alert time (evening 6–11 PM or morning 3–6 AM IST). Pass --mode evening|morning to force.");
    return;
  }
  if (!dry && !process.env.TELEGRAM_BOT_TOKEN) {
    console.log("TELEGRAM_BOT_TOKEN not set: skipping alerts.");
    return;
  }
  const key = process.env.INGEST_KEY;
  if (!key) throw new Error("INGEST_KEY is not set");
  const res = await runAlerts({
    store: alertJobStore(supabase() as unknown as Parameters<typeof alertJobStore>[0], key),
    tg: dry ? null : telegram(process.env.TELEGRAM_BOT_TOKEN),
    site: publicSiteUrl(),
    mode,
    log: (m) => console.log(m),
  });
  console.log(dry ? "dry run: nothing sent" : `sent ${res.sent} messages to ${res.subscribers} subscribers`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
