import type { Metadata } from "next";
import { Suspense } from "react";
import { SkySkeleton } from "@/components/Skeletons";
import { getAccuracy } from "@/lib/data";
import { REGION_LABEL, type Region } from "@/lib/spots-data";

export const metadata: Metadata = { title: "How accurate is it?" };

export default function AccuracyPage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pt-5 sm:px-6 sm:pt-8">
      <header>
        <h1 className="font-display text-3xl sm:text-4xl">How accurate is it?</h1>
        <p className="mt-1 text-mist-300">Every rating from the beach is checked against what we forecast. We publish the results, good or bad.</p>
      </header>
      <Suspense fallback={<SkySkeleton className="h-56 !rounded-[1.75rem]" />}>
        <Stats />
      </Suspense>
      <section className="rounded-[1.75rem] border border-white/8 bg-ink-900/70 p-5 text-sm leading-relaxed text-mist-300">
        <h2 className="mb-2 font-display text-xl text-mist-100">How the score works</h2>
        <p>
          For each beach we follow the line toward the rising sun 400 km out to sea and read low, mid and high cloud from three weather models
          (ECMWF, GFS and ICON), plus haze from CAMS. Low cloud 25–150 km out hides the sun. High and mid cloud overhead catches colour, but only
          if low cloud 200–400 km east isn&apos;t shading it. The models are scored separately, and their disagreement sets the confidence.
        </p>
        <p className="mt-3">
          Once we have a few hundred ratings, a machine-learning model trained on them, region by region, takes over from these rules.
        </p>
      </section>
    </div>
  );
}

async function Stats() {
  const a = await getAccuracy();
  if (!a.matched) {
    return (
      <section className="flex flex-col gap-3 rounded-[1.75rem] border border-dashed border-white/15 p-6 text-center">
        <p className="font-display text-5xl text-mist-200">{a.ratings}</p>
        <p className="text-mist-300">ratings so far. Stats appear once forecasts can be checked against real mornings.</p>
        <p className="text-sm text-mist-400">Rate a sunrise from any beach page to help.</p>
      </section>
    );
  }
  const pct = (v: number | null) => (v == null ? "–" : `${Math.round(v * 100)}%`);
  return (
    <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <Tile label="Ratings" value={String(a.ratings)} />
      <Tile label="Sun call right" value={pct(a.hit_rate)} hint="Predicted ≥50% and seen, or <50% and hidden" />
      <Tile label="Brier score" value={a.brier == null ? "–" : a.brier.toFixed(2)} hint="0 is perfect, 0.25 is a coin flip" />
      <Tile label="Colour error" value={a.colour_mae == null ? "–" : `±${Math.round(a.colour_mae)}`} hint="Average gap between score and stars" />
      <div className="col-span-full rounded-2xl bg-white/[0.03] p-4 text-sm">
        <p className="mb-2 text-mist-400">Ratings by region</p>
        <ul className="flex flex-col gap-1">
          {(Object.keys(REGION_LABEL) as Region[]).map((r) => (
            <li key={r} className="flex justify-between">
              <span>{REGION_LABEL[r]}</span>
              <span className="tabular text-mist-300">{a.by_region[r] ?? 0}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl border border-white/8 bg-ink-900/70 p-4">
      <span className="text-xs text-mist-400">{label}</span>
      <span className="font-display text-3xl tabular">{value}</span>
      {hint && <span className="text-[11px] leading-snug text-mist-400">{hint}</span>}
    </div>
  );
}
