/**
 * Supabase Edge Function "sunrise-refresh": the scheduled sync job.
 *
 * pg_cron calls it 4×/day (see supabase/migrations/0003_auto_sync.sql). It scores the next three
 * sunrises for every spot with the same code the app uses, stores them, and sends Telegram alerts
 * when it's alert time and a bot token is configured.
 *
 * Source of truth is this file + lib/. `npm run build:edge` bundles them into
 * supabase/functions/sunrise-refresh/index.ts for deployment.
 */
import { createClient } from "@supabase/supabase-js";
import { alertJobStore, alertModeAt, runAlerts } from "../lib/alert-job";
import { MODELS } from "../lib/openmeteo";
import { runPipeline } from "../lib/pipeline";
import type { Spot } from "../lib/spots-data";
import { telegram } from "../lib/telegram";

declare const Deno: {
  serve(handler: (req: Request) => Response | Promise<Response>): void;
  env: { get(key: string): string | undefined };
};
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

interface ServerConfig {
  server_key: string | null;
  cron_key: string | null;
  telegram_bot_token: string | null;
  site_url: string | null;
}

const FRESH_MS = 20 * 60_000; // ignore triggers within 20 min of a successful run
const RETRY_WINDOW_MS = 4 * 3600_000; // the "retry" run only fires if nothing succeeded in 4 h

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function job(trigger: string, cfg: ServerConfig) {
  const { data: logId } = await db.rpc("sync_begin", { p_trigger: trigger });
  const started = Date.now();
  try {
    // The spots table is the catalogue: a beach added there is forecast from the next run.
    const { data, error: spotsError } = await db.from("spots").select("id,slug,name,region,state,lat,lon,facing_az,verified").order("coast_order");
    if (spotsError || !data?.length) throw new Error(`spots: ${spotsError?.message ?? "none"}`);
    const spots: Spot[] = (data as (Omit<Spot, "facingAz"> & { facing_az: number })[]).map(({ facing_az, ...s }) => ({ ...s, facingAz: facing_az }));
    const rows = await runPipeline(spots, new Date(), 3, (m) => console.log(m));
    const { data: runId, error } = await db.rpc("ingest_run", { p_key: cfg.server_key, p_models: [...MODELS], p_scores: rows });
    if (error) throw new Error(`ingest_run: ${error.message}`);
    let detail = `run ${runId}: ${rows.length} spot-days in ${((Date.now() - started) / 1000).toFixed(1)}s`;

    const mode = alertModeAt(new Date());
    if (mode && cfg.telegram_bot_token) {
      const res = await runAlerts({
        store: alertJobStore(db as unknown as Parameters<typeof alertJobStore>[0], cfg.server_key!),
        tg: telegram(cfg.telegram_bot_token),
        site: cfg.site_url,
        mode,
        log: (m) => console.log(m),
      });
      detail += `; ${mode} alerts: ${res.sent} sent to ${res.subscribers} subscribers`;
    }
    console.log(detail);
    await db.rpc("sync_finish", { p_id: logId, p_ok: true, p_run_id: runId, p_detail: detail });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("sync failed:", msg);
    await db.rpc("sync_finish", { p_id: logId, p_ok: false, p_run_id: null, p_detail: msg });
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  const { data: cfg, error } = await db.rpc("server_config");
  const config = cfg as ServerConfig | null;
  if (error || !config?.cron_key || !config.server_key) return json({ error: "not configured: run supabase/setup-auto-sync.sql" }, 500);
  if (!sameSecret(req.headers.get("x-cron-key") ?? "", config.cron_key)) return json({ error: "forbidden" }, 403);

  const body = (await req.json().catch(() => ({}))) as { trigger?: string };
  const trigger = (body.trigger ?? "manual").slice(0, 40);

  const { data: status } = await db.rpc("sync_status");
  const last = (status as { last_success: string | null } | null)?.last_success;
  const age = last ? Date.now() - Date.parse(last) : Infinity;
  if (age < FRESH_MS) return json({ skipped: "a run just finished" });
  if (trigger === "retry" && age < RETRY_WINDOW_MS) return json({ skipped: "recent run succeeded" });

  // Answer pg_cron straight away; the work continues in the background.
  EdgeRuntime.waitUntil(job(trigger, config));
  return json({ started: trigger }, 202);
});
