"use client";

import { ArrowRight, ChevronRight, MapPin } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { arriveBy, verdict } from "@/lib/copy";
import { REGION_LABEL } from "@/lib/spots-data";
import { formatTime } from "@/lib/time";
import type { SpotScore } from "@/lib/types";
import { useSavedSpots } from "./SaveButton";
import { ConfidenceBadge, LabelPill, ScoreNumber } from "./Score";
import { ShareButton } from "./ShareButton";
import { SkyScene } from "./SkyScene";

export function HomeHero({ spots, dayText }: { spots: SpotScore[]; dayText: string }) {
  const saved = useSavedSpots();
  const best = useMemo(() => spots.reduce((a, b) => (b.colour > a.colour ? b : a)), [spots]);
  const [picked, setPicked] = useState<string | null>(null);

  const savedSpot = saved.map((slug) => spots.find((s) => s.slug === slug)).find(Boolean);
  const s = spots.find((x) => x.slug === picked) ?? savedSpot ?? best;
  const source = picked ? "Chosen spot" : savedSpot ? "Your saved spot" : "Best on the coast";

  const byRegion = useMemo(() => {
    const groups = new Map<string, SpotScore[]>();
    for (const sp of spots) groups.set(sp.region, [...(groups.get(sp.region) ?? []), sp]);
    return [...groups.entries()];
  }, [spots]);

  return (
    <section aria-labelledby="hero-title" className="on-sky relative isolate overflow-hidden rounded-[2rem] border border-white/10 shadow-[0_30px_80px_-30px_#ee4f8a55]">
      <SkyScene score={s.colour} pSun={s.p_sun} sceneKey={s.slug} />

      <div className="relative flex min-h-[27rem] flex-col justify-between gap-8 p-5 sm:min-h-[30rem] sm:p-8">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-snow/70">{dayText}</p>
            <label className="group relative mt-1 inline-flex cursor-pointer items-center gap-1.5 rounded-full text-snow">
              <MapPin size={16} aria-hidden className="text-snow/80" />
              <span id="hero-title" className="font-display text-xl sm:text-2xl">
                {s.name}
              </span>
              <ChevronRight size={16} aria-hidden className="rotate-90 text-snow/70 transition group-hover:translate-y-0.5" />
              <span className="sr-only">Change spot</span>
              <select
                value={s.slug}
                onChange={(e) => setPicked(e.target.value)}
                className="absolute inset-0 cursor-pointer opacity-0"
                aria-label="Choose a beach"
              >
                {byRegion.map(([region, list]) => (
                  <optgroup key={region} label={REGION_LABEL[region as keyof typeof REGION_LABEL]}>
                    {list.map((sp) => (
                      <option key={sp.slug} value={sp.slug}>
                        {sp.name} · {sp.colour} {sp.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <p className="mt-0.5 text-xs text-snow/60">
              {source} · {s.state}
            </p>
          </div>
          <ShareButton slug={s.slug} name={s.name} score={s.colour} label={s.label} time={formatTime(s.sunrise)} />
        </div>

        <motion.div key={s.slug} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="flex flex-col items-start gap-3">
          <div className="flex items-end gap-4 text-snow drop-shadow-[0_4px_30px_rgba(0,0,0,0.35)]">
            <ScoreNumber score={s.colour} size="xl" />
            <div className="mb-3 flex flex-col gap-2">
              <LabelPill label={s.label} className="!bg-black/30 backdrop-blur" />
              <span className="text-sm text-snow/80">colour score</span>
            </div>
          </div>
          <p className="max-w-md text-balance text-lg leading-snug text-snow/90">{verdict(s.label, s.p_sun)}</p>
        </motion.div>

        <div className="flex flex-col gap-4">
          <dl className="grid grid-cols-3 gap-2 rounded-2xl bg-black/30 p-3 text-snow backdrop-blur-md sm:max-w-xl">
            <Stat term="Sun visible" value={`${Math.round(s.p_sun * 100)}%`} />
            <Stat term="Arrive by" value={formatTime(arriveBy(s.peak_start))} />
            <Stat term="Peak colour" value={`${formatTime(s.peak_start).replace(/ (AM|PM)$/, "")}–${formatTime(s.peak_end)}`} />
          </dl>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="rounded-full bg-black/25 px-3 py-1.5 backdrop-blur">
              <ConfidenceBadge confidence={s.confidence} />
            </span>
            <Link
              href={`/spot/${s.slug}`}
              className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-medium text-ink-950 transition hover:bg-mist-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun"
            >
              See why <ArrowRight size={16} aria-hidden />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function Stat({ term, value }: { term: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 px-1">
      <dt className="text-[11px] uppercase tracking-wider text-snow/60">{term}</dt>
      <dd className="tabular font-mono text-sm sm:text-base">{value}</dd>
    </div>
  );
}
