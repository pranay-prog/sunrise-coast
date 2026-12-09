"use client";

import { Car, LocateFixed } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { formatTime } from "@/lib/time";
import type { NearResult } from "@/lib/types";
import { ConfidenceBadge, LabelPill, ScoreNumber, SkySwatch } from "./Score";

const CITIES = [
  { name: "Kolkata", lat: 22.57, lon: 88.36 },
  { name: "Bhubaneswar", lat: 20.3, lon: 85.82 },
  { name: "Visakhapatnam", lat: 17.69, lon: 83.22 },
  { name: "Vijayawada", lat: 16.51, lon: 80.65 },
  { name: "Chennai", lat: 13.08, lon: 80.27 },
  { name: "Puducherry", lat: 11.94, lon: 79.81 },
  { name: "Madurai", lat: 9.93, lon: 78.12 },
];
const RADII = [50, 100, 200, 400];

/** Road distance ≈ 1.3 × straight line, ~45 km/h average on coastal roads. */
function driveMinutes(km: number) {
  return Math.round(((km * 1.3) / 45) * 60);
}
function fmtDuration(min: number) {
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;
}

type Origin = { name: string; lat: number; lon: number };

export function NearMe({ dates, dayNames }: { dates: string[]; dayNames: string[] }) {
  const [origin, setOrigin] = useState<Origin>(CITIES[4]);
  const [radius, setRadius] = useState(100);
  const [day, setDay] = useState(0);
  const [status, setStatus] = useState<string | null>(null);

  const query = new URLSearchParams({ lat: String(origin.lat), lon: String(origin.lon), radius_km: String(radius), date: dates[day] }).toString();
  const [loaded, setLoaded] = useState<{ query: string; results: NearResult[] } | null>(null);
  // Results for an older query count as "still loading".
  const results = loaded?.query === query ? loaded.results : null;

  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`/api/best-near?${query}`, { signal: ctrl.signal })
      .then((res) => res.json() as Promise<{ results?: NearResult[] }>)
      .then((json) => {
        // Rank by score, minus a small cost for distance (100 km ≈ 6 points).
        const rank = (r: NearResult) => r.colour - 0.06 * r.distance_km;
        setLoaded({ query, results: (json.results ?? []).sort((a, b) => rank(b) - rank(a)) });
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setLoaded({ query, results: [] });
      });
    return () => ctrl.abort();
  }, [query]);

  function locate() {
    if (!navigator.geolocation) return setStatus("Location isn't available in this browser.");
    setStatus("Finding you…");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setStatus(null);
        setOrigin({ name: "Your location", lat: Number(p.coords.latitude.toFixed(3)), lon: Number(p.coords.longitude.toFixed(3)) });
      },
      () => setStatus("Couldn't get your location. Pick a city instead."),
      { timeout: 10_000, maximumAge: 600_000 },
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 rounded-[1.75rem] border border-white/8 bg-ink-900/70 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={locate}
            className={`inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-sm transition ${origin.name === "Your location" ? "bg-white text-ink-950" : "border border-white/10 bg-white/5 hover:bg-white/10"}`}
          >
            <LocateFixed size={16} aria-hidden /> Use my location
          </button>
          <label className="sr-only" htmlFor="city">
            Start from city
          </label>
          <select
            id="city"
            value={CITIES.some((c) => c.name === origin.name) ? origin.name : ""}
            onChange={(e) => setOrigin(CITIES.find((c) => c.name === e.target.value) ?? origin)}
            className="rounded-full border border-white/10 bg-ink-800 px-3.5 py-2 text-sm"
          >
            <option value="" disabled>
              Pick a city
            </option>
            {CITIES.map((c) => (
              <option key={c.name}>{c.name}</option>
            ))}
          </select>
        </div>
        {status && (
          <p role="status" className="text-xs text-mist-300">
            {status}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="radiogroup" aria-label="Distance" className="flex gap-1 rounded-full bg-white/5 p-1">
            {RADII.map((r) => (
              <button
                key={r}
                role="radio"
                aria-checked={r === radius}
                onClick={() => setRadius(r)}
                className={`rounded-full px-3 py-1.5 text-xs transition ${r === radius ? "bg-white text-ink-950" : "text-mist-300 hover:text-mist-100"}`}
              >
                {r} km
              </button>
            ))}
          </div>
          <div role="radiogroup" aria-label="Morning" className="flex gap-1 rounded-full bg-white/5 p-1">
            {dayNames.map((n, i) => (
              <button
                key={n}
                role="radio"
                aria-checked={i === day}
                onClick={() => setDay(i)}
                className={`rounded-full px-3 py-1.5 text-xs transition ${i === day ? "bg-white text-ink-950" : "text-mist-300 hover:text-mist-100"}`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      </div>

      <p className="text-sm text-mist-400" aria-live="polite">
        {results == null ? "Searching…" : results.length ? `${results.length} beaches within ${radius} km of ${origin.name}, best trade-off of colour and distance first` : `No beaches within ${radius} km of ${origin.name}. Try a bigger radius.`}
      </p>

      <ol className="flex flex-col gap-3">
        {(results ?? []).map((r, i) => {
          const drive = driveMinutes(r.distance_km);
          const leave = new Date(new Date(r.peak_start).getTime() - (drive + 10) * 60_000);
          return (
            <motion.li key={r.slug} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
              <Link
                href={`/spot/${r.slug}`}
                className={`flex items-center gap-4 rounded-3xl border p-3 transition hover:bg-white/5 ${i === 0 ? "border-ember/40 bg-ember/[0.06]" : "border-white/8 bg-ink-900/60"}`}
              >
                <SkySwatch score={r.colour} className="size-16 shrink-0 rounded-2xl" />
                <div className="min-w-0 flex-1">
                  {i === 0 && <p className="text-[11px] font-medium uppercase tracking-wider text-ember">Best pick</p>}
                  <p className="truncate font-medium">{r.name}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-mist-400">
                    <span className="inline-flex items-center gap-1">
                      <Car size={13} aria-hidden /> {Math.round(r.distance_km)} km · ~{fmtDuration(drive)}
                    </span>
                    <span>Leave by {formatTime(leave)}</span>
                  </p>
                  <div className="mt-1.5">
                    <ConfidenceBadge confidence={r.confidence} />
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <ScoreNumber score={r.colour} size="sm" />
                  <LabelPill label={r.label} />
                </div>
              </Link>
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}
