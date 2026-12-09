"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { ArrowRight, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { setWorkerUrl } from "maplibre-gl";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ExpressionSpecification, StyleSpecification } from "maplibre-gl";
import MapGL, {
  Layer,
  Marker,
  NavigationControl,
  Source,
  type MapRef,
} from "react-map-gl/maplibre";
import { destination, haversineKm } from "@/lib/geo";
import { themedStyle } from "@/lib/map-style";
import { scoreColor } from "@/lib/palette";
import { themeById } from "@/lib/themes";
import { formatTime } from "@/lib/time";
import type { SpotScore } from "@/lib/types";
import { LabelPill, ScoreNumber, SkySwatch } from "./Score";
import { useTheme } from "./ThemePicker";

const FALLBACK_STYLE =
  "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";
// The east coast with room for the sunrise wedges; the map can't wander off to other continents.
const COAST_BOUNDS: [number, number, number, number] = [76.8, 7.6, 89.2, 22.4];
const MAX_BOUNDS: [number, number, number, number] = [62, -2, 104, 32];

// Served from /public (copied on install by scripts/copy-maplibre-worker.mjs).
if (typeof window !== "undefined")
  setWorkerUrl(`${window.location.origin}/maplibre-gl-worker.mjs`);

export default function MapView({
  dates,
  dayNames,
  forecasts,
}: {
  dates: string[];
  dayNames: string[];
  forecasts: Record<string, SpotScore[]>;
}) {
  const [day, setDay] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const mapRef = useRef<MapRef>(null);
  const reduce = useReducedMotion();
  const theme = themeById(useTheme());
  const [style, setStyle] = useState<StyleSpecification | string | null>(null);
  useEffect(() => {
    let live = true;
    themedStyle(theme.map)
      .then((spec) => live && setStyle(spec))
      .catch(() => live && setStyle(FALLBACK_STYLE));
    return () => {
      live = false;
    };
  }, [theme]);
  const spots = useMemo(
    () => forecasts[dates[day]] ?? [],
    [forecasts, dates, day],
  );
  const sel = spots.find((s) => s.slug === selected) ?? null;

  // Coastline through the spots, coloured by interpolating neighbouring scores.
  const { coast, gradient } = useMemo(() => {
    const ordered = [...spots].sort((a, b) => a.coast_order - b.coast_order);
    const coords = ordered.map((s) => [s.lon, s.lat]);
    const cum = [0];
    for (let i = 1; i < ordered.length; i++)
      cum.push(cum[i - 1] + haversineKm(ordered[i - 1], ordered[i]));
    const total = cum[cum.length - 1] || 1;
    const stops: (number | string)[] = [];
    let last = -1;
    ordered.forEach((s, i) => {
      const f = cum[i] / total;
      if (f <= last) return;
      last = f;
      stops.push(f, scoreColor(s.colour));
    });
    return {
      coast: {
        type: "Feature" as const,
        properties: {},
        geometry: { type: "LineString" as const, coordinates: coords },
      },
      gradient: [
        "interpolate",
        ["linear"],
        ["line-progress"],
        ...stops,
      ] as unknown as ExpressionSpecification,
    };
  }, [spots]);

  // Sunrise-direction wedges.
  const wedges = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: spots.map((s) => {
        const a = destination(s, s.sunrise_az - 6, 70);
        const b = destination(s, s.sunrise_az + 6, 70);
        return {
          type: "Feature" as const,
          properties: { color: scoreColor(s.colour) },
          geometry: {
            type: "Polygon" as const,
            coordinates: [
              [
                [s.lon, s.lat],
                [a.lon, a.lat],
                [b.lon, b.lat],
                [s.lon, s.lat],
              ],
            ],
          },
        };
      }),
    }),
    [spots],
  );

  // Gentle pulse on the wedges.
  const pulseBase = theme.dark ? 0.12 : 0.2;
  useEffect(() => {
    if (reduce) return;
    let raf = 0;
    const tick = (t: number) => {
      const map = mapRef.current?.getMap();
      if (map?.getLayer("wedges"))
        map.setPaintProperty(
          "wedges",
          "fill-opacity",
          pulseBase + 0.1 * (0.5 + 0.5 * Math.sin(t / 700)),
        );
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduce, pulseBase]);

  return (
    <div className="fixed inset-0 bg-ink-950">
      {!style && (
        <div
          aria-hidden
          className="absolute inset-0 animate-shimmer bg-[radial-gradient(60%_50%_at_60%_55%,var(--color-ink-800),transparent)]"
        />
      )}
      {style && (
        <MapGL
          ref={mapRef}
          mapStyle={style}
          initialViewState={{
            bounds: COAST_BOUNDS,
            fitBoundsOptions: {
              padding: { top: 100, bottom: 130, left: 24, right: 24 },
            },
          }}
          minZoom={3.6}
          maxBounds={MAX_BOUNDS}
          attributionControl={{ compact: true }}
          style={{ width: "100%", height: "100%" }}
          onClick={() => setSelected(null)}
        >
          <NavigationControl position="top-right" showCompass={false} />
          <Source id="wedges" type="geojson" data={wedges}>
            <Layer
              id="wedges"
              type="fill"
              paint={{
                "fill-color": ["get", "color"],
                "fill-opacity": theme.dark ? 0.18 : 0.3,
              }}
            />
          </Source>
          <Source id="coast" type="geojson" data={coast} lineMetrics>
            <Layer
              id="coast-glow"
              type="line"
              layout={{ "line-cap": "round", "line-join": "round" }}
              paint={{
                "line-width": 18,
                "line-blur": 14,
                "line-opacity": theme.dark ? 0.55 : 0.4,
                "line-gradient": gradient,
              }}
            />
            <Layer
              id="coast-core"
              type="line"
              layout={{ "line-cap": "round", "line-join": "round" }}
              paint={{ "line-width": 3, "line-gradient": gradient }}
            />
          </Source>
          {spots.map((s) => {
            const size = 22 + Math.round((s.colour / 100) * 18);
            const active = s.slug === selected;
            return (
              <Marker
                key={s.slug}
                longitude={s.lon}
                latitude={s.lat}
                anchor="center"
                style={{ zIndex: active ? 10 : Math.round(s.colour / 10) }}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelected(s.slug);
                  }}
                  aria-label={`${s.name}: ${s.colour}, ${s.label}`}
                  className={`grid place-items-center rounded-full font-semibold text-night transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${active ? "scale-125 ring-2 ring-white" : ""}`}
                  style={{
                    width: size,
                    height: size,
                    fontSize: size > 30 ? 12 : 10,
                    background: `radial-gradient(circle at 35% 30%, #fff8 0%, ${scoreColor(s.colour)} 55%)`,
                    boxShadow: `0 0 ${Math.round(s.colour / 4)}px ${scoreColor(s.colour)}aa`,
                  }}
                >
                  {s.colour}
                </button>
              </Marker>
            );
          })}
        </MapGL>
      )}

      {/* Day switcher + legend */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col items-center gap-2 p-3 pt-[max(env(safe-area-inset-top),12px)]">
        <div
          role="tablist"
          aria-label="Morning"
          className="pointer-events-auto flex gap-1 rounded-full border border-white/10 bg-ink-900/85 p-1 backdrop-blur-xl"
        >
          {dates.map((d, i) => (
            <button
              key={d}
              role="tab"
              aria-selected={i === day}
              onClick={() => setDay(i)}
              className={`rounded-full px-4 py-2 text-sm transition ${i === day ? "bg-white text-ink-950" : "text-mist-300 hover:text-mist-100"}`}
            >
              {dayNames[i]}
            </button>
          ))}
        </div>
        <div
          aria-hidden
          className="pointer-events-auto flex items-center gap-2 rounded-full bg-ink-900/70 px-3 py-1.5 text-[11px] text-mist-300 backdrop-blur"
        >
          Poor
          <span
            className="h-1.5 w-28 rounded-full"
            style={{
              background: `linear-gradient(90deg, ${[0, 25, 45, 65, 85, 100].map(scoreColor).join(",")})`,
            }}
          />
          Epic
        </div>
      </div>

      <AnimatePresence>
        {sel && (
          <motion.div
            key={sel.slug}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            className="absolute inset-x-3 bottom-24 mx-auto max-w-md overflow-hidden rounded-3xl border border-white/10 bg-ink-900/95 shadow-2xl backdrop-blur-xl"
          >
            <div className="flex items-center gap-4 p-4">
              <SkySwatch
                score={sel.colour}
                className="size-16 shrink-0 rounded-2xl"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-lg">{sel.name}</p>
                <p className="text-xs text-mist-400">
                  {sel.state} · sunrise {formatTime(sel.sunrise)} · ☀{" "}
                  {Math.round(sel.p_sun * 100)}%
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <ScoreNumber score={sel.colour} size="sm" />
                  <LabelPill label={sel.label} />
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close"
                className="self-start rounded-full p-1.5 text-mist-400 hover:bg-white/5"
              >
                <X size={16} />
              </button>
            </div>
            <Link
              href={`/spot/${sel.slug}`}
              className="flex items-center justify-between border-t border-white/8 px-4 py-3 text-sm text-mist-100 hover:bg-white/5"
            >
              Open full forecast <ArrowRight size={16} aria-hidden />
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
