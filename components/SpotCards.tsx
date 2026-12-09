import Link from "next/link";
import { REGION_LABEL } from "@/lib/spots-data";
import { formatTime } from "@/lib/time";
import type { SpotScore } from "@/lib/types";
import { LabelPill, ScoreBar, ScoreNumber, SkySwatch } from "./Score";

/** Tall card for the "best on the coast" rail. */
export function RailCard({ s, rank }: { s: SpotScore; rank: number }) {
  return (
    <Link
      href={`/spot/${s.slug}`}
      className="group relative flex w-40 shrink-0 snap-start flex-col overflow-hidden rounded-3xl border border-white/8 bg-ink-800 transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-sun"
    >
      <SkySwatch score={s.colour} className="h-24 w-full" />
      <span className="absolute left-3 top-3 text-[11px] font-medium text-snow/70">#{rank}</span>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="flex items-baseline justify-between">
          <ScoreNumber score={s.colour} size="sm" />
          <LabelPill label={s.label} />
        </div>
        <div>
          <p className="truncate text-sm font-medium text-mist-100">{s.name}</p>
          <p className="text-xs text-mist-400">
            {s.state} · {formatTime(s.sunrise)}
          </p>
        </div>
      </div>
    </Link>
  );
}

/** Compact list row used in region lists. */
export function SpotRow({ s }: { s: SpotScore }) {
  return (
    <Link
      href={`/spot/${s.slug}`}
      className="group flex items-center gap-3 rounded-2xl px-2 py-2.5 transition-colors hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-sun"
    >
      <SkySwatch score={s.colour} className="size-10 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-sm font-medium">{s.name}</p>
          <span className="tabular text-sm text-mist-200">
            {s.colour} <span className="text-mist-400">· {s.label}</span>
          </span>
        </div>
        <div className="mt-1.5 flex items-center gap-3">
          <ScoreBar score={s.colour} />
          <span className="tabular shrink-0 text-[11px] text-mist-400">☀ {Math.round(s.p_sun * 100)}%</span>
        </div>
      </div>
    </Link>
  );
}

export function RegionSummary({ region, spots }: { region: keyof typeof REGION_LABEL; spots: SpotScore[] }) {
  if (!spots.length) return null;
  const best = spots.reduce((a, b) => (b.colour > a.colour ? b : a));
  const avg = Math.round(spots.reduce((a, b) => a + b.colour, 0) / spots.length);
  return (
    <section aria-labelledby={`r-${region}`} className="rounded-3xl border border-white/8 bg-ink-900/60 p-4">
      <header className="mb-2 flex items-end justify-between px-2">
        <div>
          <h3 id={`r-${region}`} className="font-display text-lg">
            {REGION_LABEL[region]}
          </h3>
          <p className="text-xs text-mist-400">
            Best: <span className="text-mist-200">{best.name}</span> ({best.colour}) · coast average {avg}
          </p>
        </div>
      </header>
      <div className="flex flex-col">
        {spots.map((s) => (
          <SpotRow key={s.slug} s={s} />
        ))}
      </div>
    </section>
  );
}
