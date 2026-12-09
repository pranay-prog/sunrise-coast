/**
 * Refresh job: score the next 3 sunrises for every spot and store them.
 *
 *   npm run refresh            # writes to Supabase
 *   npm run refresh -- --dry   # prints a summary, writes nothing
 *
 * Runs from GitHub Actions twice a day (see .github/workflows/refresh.yml),
 * so there is no serverless timeout and no secret HTTP endpoint to protect.
 * Needs NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and INGEST_KEY.
 */
import { createClient } from "@supabase/supabase-js";
import { MODELS } from "../lib/openmeteo";
import { runPipeline } from "../lib/pipeline";
import { SPOTS } from "../lib/spots-data";

async function main() {
  const dry = process.argv.includes("--dry");
  const started = Date.now();
  const rows = await runPipeline(SPOTS, new Date(), 3, (m) => console.log(m));
  console.log(`scored ${rows.length} spot-days in ${((Date.now() - started) / 1000).toFixed(1)}s`);

  const top = rows
    .filter((r) => r.lead_days === 0)
    .sort((a, b) => b.colour - a.colour)
    .slice(0, 8);
  for (const r of top) {
    const slug = SPOTS.find((s) => s.id === r.spot_id)?.slug;
    console.log(`  ${r.target_date} ${slug?.padEnd(16)} colour ${String(r.colour).padStart(3)}  p_sun ${r.p_sun.toFixed(2)}  conf ${r.confidence.toFixed(2)}  ${r.label}`);
  }
  if (dry) return;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const ingestKey = process.env.INGEST_KEY;
  if (!url || !anon || !ingestKey) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY or INGEST_KEY");

  const supabase = createClient(url, anon, { auth: { persistSession: false } });
  const { data, error } = await supabase.rpc("ingest_run", { p_key: ingestKey, p_models: [...MODELS], p_scores: rows });
  if (error) throw new Error(`ingest failed: ${error.message}`);
  console.log(`stored run ${data}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
