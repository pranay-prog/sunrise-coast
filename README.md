# Sunrise Coast

**Tonight, find out where on India's east coast tomorrow's sunrise is worth waking up for.**

48 hand-picked beaches from Bakkhali and Digha down to Kanyakumari, each scored every morning for
*will I see the sun?* (P(sun visible)) and *will it be colourful?* (0–100 colour score, labelled
Poor / Fair / Good / Great / Epic), with a confidence level, a peak-colour window and the reasons why.

## How it works

```
Supabase pg_cron (4 AM, 12 PM, 8:30 PM IST; 11 PM retry)
  └─ pg_net → edge function sunrise-refresh (same code as scripts/refresh.ts)
       ├─ for each spot: sunrise azimuth (suncalc) → sample points 0–400 km toward the sun
       ├─ Open-Meteo: low/mid/high cloud, humidity, rain × ECMWF, GFS, ICON (batched, de-duplicated)
       ├─ Open-Meteo air quality (CAMS): aerosol optical depth, dust, PM2.5
       ├─ lib/scoring: ray model per weather model → ensemble + confidence + "why" factors
       └─ Supabase RPC ingest_run (secret key) → forecast_runs + scores
Next.js 16 (Vercel)
  ├─ pages read latest_scores (cached 10 min)      /  /map  /spot/[slug]  /near  /accuracy
  ├─ API: /api/forecast  /api/spots/[slug]  /api/best-near  /api/ratings  /api/og (share card)
  └─ ratings: browser → storage upload (photo) → /api/ratings → submit_rating RPC
```

### The ray model (`lib/scoring/ray.ts`)

A line of sight from the beach to the rising sun climbs above the sea by d²/2R because the Earth curves
away: 0.8 km at 100 km, 1.8 km at 150 km, 7 km at 300 km. So:

- **Sun visible**: low cloud 25–150 km out and mid cloud 150–300 km out block the disc; overhead fog,
  rain, mist and a sunrise that comes up along the coastline instead of over the sea cut it further.
- **Colour**: high/mid cloud overhead (0–100 km) is the canvas, best at 25–75 % cover. Before sunrise it is
  lit by rays that graze the sea ~320 km east, so low cloud 200–400 km out shades it. Light haze warms the
  colours, heavy haze (North-India winter haze over Odisha/WB) washes them out.
- Each weather model is scored separately; their spread plus lead time sets **confidence**.
- Every run stores the full feature vector (`scores.features`) so the ML model can be trained later
  without re-fetching anything.

## Run it locally

```bash
npm install                 # also copies the MapLibre worker into public/
cp .env.example .env.local  # fill in the values (see below)
npm run refresh             # score the next 3 mornings and store them (~10 s)
npm run dev                 # http://localhost:3000
```

Other scripts: `npm test` (Vitest), `npm run refresh -- --dry` (score without writing),
`npm run gen:seed` (regenerate `supabase/seed.sql` after editing `lib/spots-data.ts`),
`npm run alerts -- --dry` (print tonight's alert messages without sending).

### Environment

| Variable | Where | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | app + job | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | app + job | Publishable key. Safe in the browser: all writes go through validated RPCs |
| `INGEST_KEY` | server + jobs | Secret checked by `ingest_run` and the alert functions. Its bcrypt hash lives in `private.ingest_keys` |
| `NEXT_PUBLIC_SITE_URL` | app (optional) | Absolute URL for share-card and alert links. Vercel's production URL is used if unset |
| `TELEGRAM_BOT_TOKEN` | server + alert job | From @BotFather. Without it the alert job does nothing |
| `TELEGRAM_WEBHOOK_SECRET` | server | Checked on every webhook call |
| `NEXT_PUBLIC_TELEGRAM_BOT` | app | Bot username, for the "Connect Telegram" link |

To rotate the ingest key, run in the Supabase SQL editor:
`update private.ingest_keys set key_hash = extensions.crypt('NEW_KEY', extensions.gen_salt('bf')) where id = 1;`

## Sunrise compass

Every spot page has a **Where to look** card: a sky-chart dial (horizon at the rim) showing the sea, the
sunrise bearing and the sun's path for the first hour, plus directions that need no sensors
("36° to the left of straight out to sea").

**Open live compass** turns it into a real compass on phones. It uses the device orientation API: absolute
alpha on Android, `webkitCompassHeading` on iOS after a permission tap. It says "Turn 24° right" and buzzes
when you face the sunrise. **Show through camera** overlays the sunrise point, the horizon and the sun's
path at +15/30/45/60 min on the back camera. Maths: `lib/compass.ts` (unit-tested). UI:
`components/SunriseCompass.tsx`. It needs HTTPS (or localhost) for sensors and camera. Phone compasses
can be off by 10–20°, so the app says so.

## Themes

The palette button beside the bottom nav switches between **Pre-dawn** (indigo, default), **Ocean**
(teal), **Dusk** (plum) and **Daybreak** (light). The choice is saved on the device and applied before
first paint, so there is no flash.

- Page colours are CSS variables in `app/globals.css`: one `:root[data-theme=…]` block per theme.
  `ink-*` are surfaces, `mist-*` text, `white/…` overlays (inverted in Daybreak), `snow` always white.
  Wrap anything drawn on a sky gradient in `.on-sky` to keep it light-on-dark in every theme.
- The map recolours a free CARTO basemap to each theme (`lib/map-style.ts`, tints in `lib/themes.ts`).
- To add a theme: add an entry to `THEMES`, a CSS block, and the id to `THEME_BOOT_SCRIPT`.

## Alerts (Telegram)

The `/alerts` page lets anyone pick up to 12 beaches and a threshold (Good 45+, Great 65+, Epic 85+).
"Connect Telegram" creates a one-hour token and opens `t.me/<bot>?start=<token>`; tapping Start links the
chat. No account, and no chat IDs ever reach the browser.

- **Evening (~8:35 PM IST):** one message listing their beaches at or above the threshold for tomorrow,
  best first, with sun-visible %, sunrise and arrive-by time. Nothing is sent on dull days.
- **Morning (~4 AM IST, opt-in):** sent only if something changed: an alerted beach fell below the
  threshold, a new one crossed it, or a score moved 10+ points.
- Bot commands: `/best` (tomorrow's top 5), `/status`, `/stop`. Users who block the bot are unsubscribed.
- Re-running the job is safe: each chat gets at most one evening and one morning message per date.

Rules: `lib/alerts.ts` (unit-tested). Bot: `lib/telegram-bot.ts`, webhook `app/api/telegram/route.ts`.
Job: `lib/alert-job.ts`, run by the scheduled refresh straight after the 8:30 PM and 4 AM updates
(`npm run alerts` runs it by hand).

**Set up the bot**
1. In Telegram, message @BotFather, send `/newbot`, and copy the token.
2. Add `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `NEXT_PUBLIC_TELEGRAM_BOT` and `INGEST_KEY` to
   Vercel, and redeploy.
3. Locally, with the same values plus `NEXT_PUBLIC_SITE_URL=https://your-app.vercel.app` in `.env.local`,
   run `npm run telegram:setup` once. This registers the webhook and the command menu.
4. Give the scheduled job the token, in the Supabase SQL editor:
   `select vault.create_secret('<bot token>', 'telegram_bot_token');` and
   `select vault.create_secret('https://your-app.vercel.app', 'sunrise_site_url');`

To try the bot before deploying, run `npm run telegram:poll` (long polling, no webhook needed) next to
`npm run dev`. Run `telegram:setup` again afterwards, because polling removes the webhook.

## Automatic sync

The 3-day forecast rolls forward and refreshes on its own, entirely inside Supabase. No laptop, server
or GitHub needed.

| IST | What happens |
| --- | --- |
| 4:00 AM | Pre-dawn update with the newest model runs; morning "it changed" alerts |
| 12:00 PM | Midday update |
| 8:30 PM | Evening update; "tomorrow looks good" alerts |
| 11:00 PM | Retry, only if the last successful run is over 4 hours old |

- `pg_cron` calls `private.trigger_refresh()`, which uses `pg_net` to POST to the edge function
  `sunrise-refresh` with a secret header (`x-cron-key`, kept in Vault). Calls without it get 403.
- The function reads the beaches from the `spots` table, fetches Open-Meteo, scores 48 × 3 days
  (about 3 seconds), writes a new run through `ingest_run`, then sends alerts if a bot token is set.
- Each run is logged in `private.sync_log`. `public.sync_status()` returns the last run, last success and
  whether it failed. The home page shows "Updated … · next …" and turns amber if an update is late.
- Pages cache scores for 5–10 minutes, so new data shows up shortly after each run.
- Four runs a day use about 4,400 of Open-Meteo's 10,000 free daily calls.

**Set it up on a new Supabase project**
1. Apply `supabase/migrations/0003_auto_sync.sql`.
2. Edit the project URL in `supabase/setup-auto-sync.sql` and run it in the SQL editor. It creates the
   Vault secrets and keys inside the database, so nothing secret is copied around.
3. `npm run build:edge`, then `npx supabase functions deploy sunrise-refresh --no-verify-jwt`.
   Source: `edge/sunrise-refresh.ts` plus `lib/`; the build bundles it into `supabase/functions/`.
4. Test it: `select private.trigger_refresh('manual');` then
   `select * from private.sync_log order by id desc limit 5;`

Free Supabase projects pause after about a week with no visits. Once the site is live and getting
traffic this does not happen; otherwise restore the project from the dashboard.

To refresh by hand from your computer instead, run `npm run refresh` (needs `INGEST_KEY` in `.env.local`).

## Database (Supabase)

`supabase/migrations/` creates everything (`0001_init.sql`, `0002_alerts.sql`, `0003_auto_sync.sql`); `supabase/seed.sql` loads the spots.

- `spots`, `forecast_runs`, `scores` (+ view `latest_scores`): public read via RLS.
- `ratings`: no direct access. `submit_rating` (validates spot, date window, stars, photo path) and
  `spot_ratings` (hides device IDs) are the only way in or out.
- `best_near(lat, lon, radius_km, date)`: PostGIS distance search.
- `accuracy_summary()`: hit rate, Brier score and colour error from ratings vs forecasts.
- Alerts: subscribers, one-hour link tokens and a send log live in the `private` schema (not exposed by
  the API). The app can only create a token (`alert_create_pending`); every other alert function
  requires `INGEST_KEY`.
- Storage bucket `sunrise-photos`: public read; anonymous upload only under `ratings/`, images ≤ 5 MB.

## Deploy

1. Push this folder to a GitHub repo and import it into **Vercel**. Add the two `NEXT_PUBLIC_SUPABASE_*` variables.
2. Forecast updates already run in Supabase (see "Automatic sync"); nothing else to schedule.
3. For alerts, follow "Set up the bot" above.

## Data licences

Weather and air-quality data: [Open-Meteo](https://open-meteo.com) (CC BY 4.0). The free API is for
**non-commercial use**; switch to their paid API before charging money. Basemap © OpenStreetMap
contributors © CARTO.

## Roadmap

- **Alerts**: Web Push for people without Telegram; per-spot thresholds.
- **Proxy labels**: label past mornings from ERA5 direct radiation in the hour after sunrise, so the ML
  model doesn't have to wait for hundreds of user ratings.
- **ML model**: LightGBM on `scores.features` + ratings, time-based splits, calibrated per region; compare
  against "monthly average" and "yesterday" baselines; track AUC and Brier score weekly.
- **Spot catalogue**: verify coordinates, facing direction and horizon obstructions on the ground
  (`verified` flag in `lib/spots-data.ts`).
- Before public launch: anonymous auth + CAPTCHA (or rate limiting) on ratings, uploads and alert sign-ups.
