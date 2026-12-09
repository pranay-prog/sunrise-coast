"use client";

import { motion, useReducedMotion } from "motion/react";
import { useId } from "react";
import { EARTH_RADIUS_KM } from "@/lib/geo";
import { compass } from "@/lib/palette";
import type { LayerSample } from "@/lib/scoring/types";

/**
 * Side view along the sunrise direction: you on the beach (left), the sea out
 * to 400 km (right) and the sun just below the horizon. Cloud layers are drawn
 * at their forecast amounts. The gold line is the path sunlight takes to your
 * eye (it climbs because the Earth curves away); the pink line is the light
 * that paints high cloud overhead before sunrise.
 */
const W = 360;
const H = 230;
const X0 = 34; // observer x
const X1 = 340; // 400 km
const SEA_Y = 190;
const MAX_KM = 400;

// Altitude → y with extra room for the low layer (piecewise linear).
function altY(km: number): number {
  const a = Math.max(0, Math.min(13, km));
  let px: number;
  if (a <= 2) px = a * 30; // 0–2 km → 0–60
  else if (a <= 6) px = 60 + (a - 2) * 15; // 2–6 → 60–120
  else px = 120 + (a - 6) * 8.5; // 6–13 → 120–180
  return SEA_Y - px;
}
const kmX = (km: number) => X0 + (km / MAX_KM) * (X1 - X0);

const LAYERS = [
  { key: "low", base: 0.5, top: 2.0, label: "Low", sub: "0.5–2 km" },
  { key: "mid", base: 2.5, top: 6.0, label: "Mid", sub: "2–6 km" },
  { key: "high", base: 7.0, top: 11.5, label: "High", sub: "7–12 km" },
] as const;

/** Smooth closed band through cloud amounts along the ray. */
function bandPath(samples: LayerSample[], layer: "low" | "mid" | "high", base: number, top: number): string {
  const mid = (base + top) / 2;
  const half = (top - base) / 2;
  const pts = samples.map((s) => {
    const c = s[layer] / 100;
    const h = half * Math.sqrt(c); // sqrt so thin cover still shows
    return { x: kmX(s.km), up: altY(mid + h), dn: altY(mid - h * 0.8) };
  });
  // extend to the edges
  const first = { ...pts[0], x: X0 - 6 };
  const last = { ...pts[pts.length - 1], x: X1 + 8 };
  const all = [first, ...pts, last];
  const line = (key: "up" | "dn", arr: typeof all) =>
    arr
      .map((p, i) => {
        if (i === 0) return `${key === "up" ? "M" : "L"}${p.x.toFixed(1)},${p[key].toFixed(1)}`;
        const prev = arr[i - 1];
        const cx = (prev.x + p.x) / 2;
        return `C${cx.toFixed(1)},${prev[key].toFixed(1)} ${cx.toFixed(1)},${p[key].toFixed(1)} ${p.x.toFixed(1)},${p[key].toFixed(1)}`;
      })
      .join(" ");
  return `${line("up", all)} ${line("dn", [...all].reverse())} Z`;
}

function curve(points: [number, number][]): string {
  return points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
}

export function SkyCrossSection({ ray, sunriseAz, colour }: { ray: LayerSample[]; sunriseAz: number; colour: number }) {
  const id = useId().replace(/:/g, "");
  const reduce = useReducedMotion();

  // Line of sight to the rising sun: height above the sea = d²/2R.
  const los: [number, number][] = [];
  for (let d = 0; d <= MAX_KM; d += 10) los.push([kmX(d), altY((d * d) / (2 * EARTH_RADIUS_KM))]);

  // Light reaching 8 km cloud overhead grazes the sea ~320 km out.
  const H8 = 8;
  const T = Math.sqrt(2 * EARTH_RADIUS_KM * H8);
  const lit: [number, number][] = [];
  for (let d = 0; d <= MAX_KM; d += 10) lit.push([kmX(d), altY(((T - d) * (T - d)) / (2 * EARTH_RADIUS_KM))]);

  // Where the line of sight passes through thick low/mid cloud → blocked.
  const blocked = ray.filter((s) => {
    const alt = (s.km * s.km) / (2 * EARTH_RADIUS_KM);
    return (alt >= 0.4 && alt <= 2.2 && s.low >= 50) || (alt > 2.2 && alt <= 6.5 && s.mid >= 60);
  });

  const highLit = colour >= 45;
  const tones = {
    low: "#8890ab",
    mid: "#a597c4",
    high: highLit ? "#f6a0a8" : "#c6c4d8",
  };

  return (
    <figure className="flex flex-col gap-3">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${id}-t ${id}-d`} className="on-sky w-full overflow-visible">
        <title id={`${id}-t`}>Sky cross-section toward the sunrise</title>
        <desc id={`${id}-d`}>
          {`Cloud along the sunrise direction (${Math.round(sunriseAz)}°). ` +
            ray.map((r) => `${r.km} km: low ${r.low}%, mid ${r.mid}%, high ${r.high}%`).join("; ")}
        </desc>
        <defs>
          <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#0d1024" />
            <stop offset="0.7" stopColor="#1b1838" />
            <stop offset="1" stopColor="#4b2350" />
          </linearGradient>
          <radialGradient id={`${id}-sun`}>
            <stop offset="0" stopColor="#fff3d1" />
            <stop offset="0.3" stopColor="#ffd27a" />
            <stop offset="1" stopColor="#ffd27a" stopOpacity="0" />
          </radialGradient>
          <filter id={`${id}-soft`} x="-10%" y="-40%" width="120%" height="180%">
            <feGaussianBlur stdDeviation="2.2" />
          </filter>
          <clipPath id={`${id}-above`}>
            <rect x="0" y="0" width={W} height={SEA_Y} />
          </clipPath>
        </defs>

        <rect x="0" y="0" width={W} height={SEA_Y} rx="14" fill={`url(#${id}-sky)`} />

        {/* altitude guides */}
        {LAYERS.map((l) => (
          <g key={l.key}>
            <line x1={X0} x2={X1} y1={altY(l.base)} y2={altY(l.base)} stroke="#ffffff10" strokeDasharray="2 4" />
            <text x={X0 - 6} y={altY((l.base + l.top) / 2) + 3} textAnchor="end" className="fill-mist-400" fontSize="9">
              {l.label}
            </text>
          </g>
        ))}

        {/* sun below the horizon */}
        <g clipPath={`url(#${id}-above)`}>
          <circle cx={X1 + 4} cy={SEA_Y + 6} r="38" fill={`url(#${id}-sun)`} opacity="0.85" />
          <circle cx={X1 + 4} cy={SEA_Y + 6} r="9" fill="#fff1cf" />
        </g>

        {/* cloud bands */}
        {LAYERS.map((l, i) => (
          <motion.path
            key={l.key}
            d={bandPath(ray, l.key, l.base, l.top)}
            fill={tones[l.key]}
            filter={`url(#${id}-soft)`}
            initial={reduce ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: l.key === "low" ? 0.85 : 0.7, y: 0 }}
            transition={{ delay: 0.15 * i, duration: 0.7 }}
          />
        ))}

        {/* light paths */}
        <motion.path
          d={curve(lit)}
          fill="none"
          stroke="#ee4f8a"
          strokeWidth="1.2"
          strokeDasharray="3 3"
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 0.8 }}
          transition={{ duration: 1, delay: 0.9 }}
        />
        <motion.path
          d={curve(los)}
          fill="none"
          stroke="#ffd27a"
          strokeWidth="1.8"
          initial={reduce ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.2, delay: 0.3 }}
        />
        {blocked.map((s) => (
          <g key={s.km}>
            <circle cx={kmX(s.km)} cy={altY((s.km * s.km) / (2 * EARTH_RADIUS_KM))} r="5.5" fill="#f2777a" opacity="0.25" />
            <path
              d={`M${kmX(s.km) - 3},${altY((s.km * s.km) / (2 * EARTH_RADIUS_KM)) - 3} l6,6 m0,-6 l-6,6`}
              stroke="#f2777a"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </g>
        ))}

        {/* sea + observer */}
        <rect x="0" y={SEA_Y} width={W} height={H - SEA_Y} fill="#070912" />
        <line x1="0" x2={W} y1={SEA_Y} y2={SEA_Y} stroke="#ffffff30" />
        <path d={`M0,${SEA_Y} L${X0 + 4},${SEA_Y} L${X0 + 4},${SEA_Y + 6} L0,${SEA_Y + 9} Z`} fill="#c9a77a" opacity="0.5" />
        <g transform={`translate(${X0 - 2}, ${SEA_Y - 11})`} fill="#eceaf4">
          <circle cx="0" cy="0" r="2.2" />
          <rect x="-1.4" y="2.6" width="2.8" height="8" rx="1.2" />
        </g>

        {/* distance axis */}
        {[0, 100, 200, 300, 400].map((km) => (
          <g key={km}>
            <line x1={kmX(km)} x2={kmX(km)} y1={SEA_Y} y2={SEA_Y + 4} stroke="#ffffff40" />
            <text x={kmX(km)} y={SEA_Y + 15} textAnchor="middle" fontSize="9" className="fill-mist-400">
              {km === 0 ? "You" : `${km} km`}
            </text>
          </g>
        ))}
        <text x={X1} y={SEA_Y + 28} textAnchor="end" fontSize="9" className="fill-mist-300">
          Sun · {Math.round(sunriseAz)}° {compass(sunriseAz)} →
        </text>
      </svg>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-mist-300">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="h-0.5 w-4 rounded bg-sun" /> Sunlight to your eye
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="h-0 w-4 border-t border-dashed border-magenta" /> Light that paints high cloud
        </span>
        {blocked.length > 0 && (
          <span className="inline-flex items-center gap-1.5 text-bad">
            <span aria-hidden>✕</span> Path blocked by cloud
          </span>
        )}
      </figcaption>
    </figure>
  );
}
