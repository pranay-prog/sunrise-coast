"use client";

import { Bell } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { arriveBy, verdict } from "@/lib/copy";
import { compass } from "@/lib/palette";
import { formatTime } from "@/lib/time";
import type { SpotScoreDetail } from "@/lib/types";
import { ConfidenceBadge, LabelPill, ScoreNumber, SkySwatch } from "./Score";
import { ShareButton } from "./ShareButton";
import { SkyCrossSection } from "./SkyCrossSection";
import { SkyScene } from "./SkyScene";
import { WhereToLook } from "./SunriseCompass";
import { TwilightTimeline } from "./TwilightTimeline";
import { ModelAgreement, WhyPanel } from "./WhyPanel";

export function SpotView({ days, dayNames }: { days: SpotScoreDetail[]; dayNames: string[] }) {
  const [i, setI] = useState(0);
  const d = days[i];

  return (
    <div className="flex flex-col gap-5">
      {/* 3-day strip */}
      <div role="tablist" aria-label="Choose a morning" className="grid grid-cols-3 gap-2">
        {days.map((day, k) => (
          <button
            key={day.target_date}
            role="tab"
            aria-selected={k === i}
            aria-controls="day-panel"
            onClick={() => setI(k)}
            className={`flex items-center gap-2.5 rounded-2xl border p-2 text-left transition ${
              k === i ? "border-white/25 bg-white/10" : "border-white/8 bg-white/[0.02] hover:bg-white/5"
            }`}
          >
            <SkySwatch score={day.colour} className="size-9 shrink-0 rounded-xl" />
            <span className="min-w-0">
              <span className="block truncate text-xs text-mist-300">{dayNames[k]}</span>
              <span className="tabular block text-sm font-medium">
                {day.colour} <span className="font-normal text-mist-400">{day.label}</span>
              </span>
            </span>
          </button>
        ))}
      </div>

      <div id="day-panel" role="tabpanel" className="flex flex-col gap-5">
        {/* Hero */}
        <section className="on-sky relative isolate overflow-hidden rounded-[2rem] border border-white/10">
          <SkyScene score={d.colour} pSun={d.p_sun} sceneKey={d.target_date} />
          <motion.div key={d.target_date} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="relative flex min-h-72 flex-col justify-between gap-6 p-5 sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-end gap-3 text-snow">
                <ScoreNumber score={d.colour} size="lg" />
                <div className="mb-1.5 flex flex-col gap-1.5">
                  <LabelPill label={d.label} className="!bg-black/30 backdrop-blur" />
                  <span className="text-xs text-snow/75">colour score</span>
                </div>
              </div>
              <div className="flex gap-2">
                <Link
                  href={`/alerts?spot=${d.slug}`}
                  aria-label={`Get alerts for ${d.name}`}
                  className="inline-flex items-center gap-2 rounded-full bg-black/25 px-3 py-2 text-sm text-snow/90 backdrop-blur-md transition hover:bg-black/40 focus-visible:outline-2 focus-visible:outline-sun"
                >
                  <Bell size={16} aria-hidden />
                  <span className="hidden sm:inline">Alert me</span>
                </Link>
                <ShareButton slug={d.slug} name={d.name} score={d.colour} label={d.label} time={formatTime(d.sunrise)} />
              </div>
            </div>
            <p className="max-w-md text-balance text-snow/90">{verdict(d.label, d.p_sun)}</p>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl bg-black/30 p-3 text-snow backdrop-blur-md sm:grid-cols-4">
              <Stat term="Sun visible" value={`${Math.round(d.p_sun * 100)}%`} />
              <Stat term="Sunrise" value={formatTime(d.sunrise)} />
              <Stat term="Arrive by" value={formatTime(arriveBy(d.peak_start))} />
              <Stat term="Sun rises" value={`${Math.round(d.sunrise_az)}° ${compass(d.sunrise_az)}`} />
            </dl>
          </motion.div>
        </section>

        <Card title="Where to look" hint="Which way the sun comes up, and how it climbs">
          <WhereToLook d={d} />
        </Card>

        <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
          <Card title="Sky toward the sunrise" hint="Cloud along a 400 km line out to sea">
            <SkyCrossSection ray={d.layers.ray} sunriseAz={d.sunrise_az} colour={d.colour} />
          </Card>
          <Card title="Why this score">
            <WhyPanel factors={d.factors} />
          </Card>
        </div>

        <Card title="Twilight timeline" hint="Drag to see how the morning unfolds">
          <TwilightTimeline civilDawn={d.civil_dawn} sunrise={d.sunrise} peakStart={d.peak_start} peakEnd={d.peak_end} colour={d.colour} />
        </Card>

        <Card title="How sure are we?">
          <div className="flex flex-col gap-4">
            <ConfidenceBadge confidence={d.confidence} />
            <ModelAgreement models={d.layers.models} agreement={d.agreement} />
            <p className="text-xs text-mist-400">
              Three global weather models score the morning separately. When they disagree, confidence drops, and it drops further for mornings
              further ahead. Forecast run {formatTime(d.run_time)}.
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}

function Stat({ term, value }: { term: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-wider text-snow/60">{term}</dt>
      <dd className="tabular font-mono text-sm">{value}</dd>
    </div>
  );
}

export function Card({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[1.75rem] border border-white/8 bg-ink-900/70 p-5">
      <header className="mb-4">
        <h2 className="font-display text-xl">{title}</h2>
        {hint && <p className="text-xs text-mist-400">{hint}</p>}
      </header>
      {children}
    </section>
  );
}
