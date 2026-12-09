"use client";

import { useMemo, useRef, useState } from "react";
import { skyStops } from "@/lib/palette";
import { formatTime } from "@/lib/time";

interface Props {
  civilDawn: string;
  sunrise: string;
  peakStart: string;
  peakEnd: string;
  colour: number;
}

const MIN = 60_000;

/**
 * Scrubber from civil twilight to the end of golden hour. The track is the
 * sky's colour over time; the peak-colour window glows. Light haptic tick when
 * you cross a key moment.
 */
export function TwilightTimeline({ civilDawn, sunrise, peakStart, peakEnd, colour }: Props) {
  const t0 = new Date(civilDawn).getTime() - 10 * MIN;
  const tSun = new Date(sunrise).getTime();
  const t1 = tSun + 35 * MIN;
  const span = t1 - t0;
  const pos = (t: number) => ((t - t0) / span) * 100;

  const marks = useMemo(
    () => [
      { t: new Date(civilDawn).getTime(), label: "Civil twilight", short: "Twilight" },
      { t: new Date(peakStart).getTime(), label: "Peak colour starts", short: "Peak" },
      { t: tSun, label: "Sunrise", short: "Sunrise" },
      { t: tSun + 25 * MIN, label: "Golden hour", short: "Golden" },
    ],
    [civilDawn, peakStart, tSun],
  );

  const [value, setValue] = useState(() => Math.round((new Date(peakStart).getTime() - t0) / MIN));
  const lastZone = useRef<number>(-1);
  const t = t0 + value * MIN;
  const inPeak = t >= new Date(peakStart).getTime() && t <= new Date(peakEnd).getTime();
  const phase = t < marks[0].t ? "Night" : t < tSun ? (inPeak ? "Peak colour" : "Twilight") : inPeak ? "Peak colour" : t < tSun + 25 * MIN ? "Sun up · golden light" : "Daylight";

  const stops = skyStops(colour);
  const track = `linear-gradient(90deg, #070a18 0%, #151a38 ${pos(marks[0].t)}%, ${stops[1]} ${pos(new Date(peakStart).getTime())}%, ${stops[2]} ${pos(tSun) - 4}%, ${stops[3]} ${pos(tSun)}%, #f6c27a ${pos(tSun + 15 * MIN)}%, #9cc3e6 100%)`;

  function onChange(v: number) {
    setValue(v);
    const tt = t0 + v * MIN;
    const zone = marks.filter((m) => tt >= m.t).length;
    if (zone !== lastZone.current) {
      lastZone.current = zone;
      if ("vibrate" in navigator) navigator.vibrate?.(8);
    }
  }

  // Spread labels so neighbours never overlap (min gap 20% of the track).
  const GAP = 20;
  const labelPos = marks.map((m) => Math.min(90, Math.max(10, pos(m.t))));
  for (let i = 1; i < labelPos.length; i++) labelPos[i] = Math.max(labelPos[i], labelPos[i - 1] + GAP);
  labelPos[labelPos.length - 1] = Math.min(labelPos[labelPos.length - 1], 90);
  for (let i = labelPos.length - 2; i >= 0; i--) labelPos[i] = Math.min(labelPos[i], labelPos[i + 1] - GAP);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <p className="font-mono text-2xl tabular" aria-live="polite">
          {formatTime(new Date(t))}
        </p>
        <p className={`text-sm ${inPeak ? "text-ember" : "text-mist-300"}`}>{phase}</p>
      </div>

      <div className="relative">
        <div aria-hidden className="absolute inset-x-0 top-1/2 h-11 -translate-y-1/2 overflow-hidden rounded-2xl" style={{ background: track }}>
          <div
            className="absolute inset-y-0 animate-shimmer rounded-xl border border-white/40"
            style={{
              left: `${pos(new Date(peakStart).getTime())}%`,
              width: `${pos(new Date(peakEnd).getTime()) - pos(new Date(peakStart).getTime())}%`,
              background: "linear-gradient(180deg, #ffffff22, #ffffff08)",
              boxShadow: "0 0 24px #ee4f8a66",
            }}
          />
          {marks.map((m) => (
            <span key={m.label} className="absolute inset-y-2 w-px bg-snow/35" style={{ left: `${pos(m.t)}%` }} />
          ))}
        </div>
        <input
          type="range"
          className="scrubber relative"
          min={0}
          max={Math.round(span / MIN)}
          step={1}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label="Time of morning"
          aria-valuetext={`${formatTime(new Date(t))}, ${phase}`}
        />
      </div>

      <ol className="relative h-8 text-[11px] text-mist-400">
        {marks.map((m, i) => (
          <li
            key={m.label}
            className="absolute flex -translate-x-1/2 flex-col items-center whitespace-nowrap"
            style={{ left: `${labelPos[i]}%` }}
          >
            <span className="text-mist-300">{m.short}</span>
            <span className="sr-only">{m.label}</span>
            <span className="font-mono tabular">{formatTime(new Date(m.t))}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
