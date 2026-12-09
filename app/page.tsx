import { connection } from "next/server";
import { Suspense } from "react";
import { HomeHero } from "@/components/HomeHero";
import { HomeSkeleton } from "@/components/Skeletons";
import { RailCard, RegionSummary } from "@/components/SpotCards";
import { getForecast } from "@/lib/data";
import type { Region } from "@/lib/spots-data";
import { isStale, nextUpdate } from "@/lib/sync";
import { dayLabel, formatTime, nextSunriseDate, shortDay } from "@/lib/time";

export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 pt-5 sm:px-6 sm:pt-8">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span aria-hidden className="relative size-7 overflow-hidden rounded-full bg-gradient-to-b from-magenta to-ember">
            <span className="absolute inset-x-0 bottom-0 h-1/2 bg-ink-950/80" />
          </span>
          <span className="font-display text-lg tracking-tight">Sunrise Coast</span>
        </div>
        <p className="hidden text-sm text-mist-400 sm:block">48 beaches · Digha → Kanyakumari</p>
      </header>
      <Suspense fallback={<HomeSkeleton />}>
        <HomeContent />
      </Suspense>
    </div>
  );
}

async function HomeContent() {
  await connection();
  const now = new Date();
  const date = nextSunriseDate(now);
  const spots = await getForecast(date);

  if (!spots.length) {
    return (
      <div className="rounded-3xl border border-white/10 bg-ink-900 p-8 text-center">
        <p className="font-display text-2xl">No forecast yet for {shortDay(date)}</p>
        <p className="mt-2 text-mist-300">The forecast updates by itself at 4 AM, 12 PM and 8:30 PM IST. The next update is at {formatTime(nextUpdate(now))}.</p>
      </div>
    );
  }

  const ranked = [...spots].sort((a, b) => b.colour - a.colour);
  const regions: Region[] = ["north", "central", "south"];
  const dayText = `${dayLabel(date, now)} · ${shortDay(date)}`;
  const lastRun = spots.reduce((a, s) => (s.run_time > a ? s.run_time : a), spots[0].run_time);
  const updated = formatTime(lastRun);
  const stale = isStale(lastRun, now);

  return (
    <>
      <HomeHero spots={spots} dayText={dayText} />

      <section aria-labelledby="best-title" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between">
          <h2 id="best-title" className="font-display text-2xl">
            Best on the coast
          </h2>
          <span className={`text-right text-xs ${stale ? "text-ember" : "text-mist-400"}`}>
            {stale ? `Forecast is late · last updated ${updated}` : `Updated ${updated} · next ${formatTime(nextUpdate(now))}`}
          </span>
        </div>
        <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6">
          {ranked.slice(0, 10).map((s, i) => (
            <RailCard key={s.slug} s={s} rank={i + 1} />
          ))}
        </div>
      </section>

      <section aria-labelledby="regions-title" className="flex flex-col gap-3">
        <h2 id="regions-title" className="font-display text-2xl">
          Every beach, north to south
        </h2>
        <div className="grid gap-4 lg:grid-cols-3">
          {regions.map((r) => (
            <RegionSummary key={r} region={r} spots={spots.filter((s) => s.region === r)} />
          ))}
        </div>
      </section>

      <footer className="pb-4 pt-2 text-center text-xs text-mist-400">
        Forecasts from ECMWF, GFS and ICON via Open-Meteo, haze from CAMS. Scores are a model, not a promise.
      </footer>
    </>
  );
}
