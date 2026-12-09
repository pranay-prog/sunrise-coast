"use client";

import { ArrowLeft, ArrowRight, Camera, CameraOff, CircleCheck, Compass, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { bearingText, countdown, headingFromOrientation, pitchFromBeta, projectToCamera, seaGuidance, sunPath, turn, type PathPoint } from "@/lib/compass";
import { formatTime } from "@/lib/time";
import type { SpotScore } from "@/lib/types";

const ALIGNED = 5; // degrees
const CAMERA_FOV = { h: 55, v: 70 }; // typical phone main camera, portrait

/* ───────────── shared ───────────── */

/** Current time, ticking every 30 s; null during server render. */
function useNow(): Date | null {
  const tick = useSyncExternalStore(
    (cb) => {
      const id = setInterval(cb, 30_000);
      return () => clearInterval(id);
    },
    () => Math.floor(Date.now() / 30_000),
    () => 0,
  );
  return tick ? new Date(tick * 30_000) : null;
}

// Rounded so server and browser render identical SVG (their trig differs in the last digits).
const r2 = (n: number) => Math.round(n * 100) / 100;
const polar = (bearing: number, r: number, c = 100) => ({
  x: r2(c + r * Math.sin((bearing * Math.PI) / 180)),
  y: r2(c - r * Math.cos((bearing * Math.PI) / 180)),
});

/** Sky-chart dial: horizon at the rim, zenith in the centre. Rotates by -heading in live mode. */
function Dial({ sunriseAz, facingAz, path, heading, className = "" }: { sunriseAz: number; facingAz: number; path: PathPoint[]; heading?: number; className?: string }) {
  const R = 78;
  const altR = (alt: number) => R * (1 - Math.max(0, alt) / 90);
  const sun = polar(sunriseAz, R);
  const seaA = polar(facingAz - 60, R + 8);
  const seaB = polar(facingAz + 60, R + 8);
  const pathD = path.map((p, i) => `${i ? "L" : "M"}${polar(p.az, altR(p.alt)).x.toFixed(1)},${polar(p.az, altR(p.alt)).y.toFixed(1)}`).join(" ");
  const live = heading != null;

  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden>
      <defs>
        <radialGradient id="dial-bg">
          <stop offset="0" stopColor="#1f2450" />
          <stop offset="1" stopColor="#0d1026" />
        </radialGradient>
        <radialGradient id="dial-sun">
          <stop offset="0" stopColor="#fff6dc" />
          <stop offset="0.35" stopColor="#ffd27a" />
          <stop offset="1" stopColor="#ffd27a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g style={{ transform: `rotate(${live ? -heading : 0}deg)`, transformOrigin: "100px 100px", transition: live ? "transform 120ms linear" : undefined }}>
        <circle cx="100" cy="100" r={R + 14} fill="url(#dial-bg)" stroke="#ffffff1a" />
        {/* sea arc */}
        <path d={`M${seaA.x},${seaA.y} A${R + 8},${R + 8} 0 0 1 ${seaB.x},${seaB.y}`} fill="none" stroke="#5fb3e0" strokeWidth="5" strokeLinecap="round" opacity="0.55" />
        <text
          {...polar(facingAz, R + 20)}
          fill="#8fd0f0"
          fontSize="7"
          textAnchor="middle"
          dominantBaseline="middle"
          letterSpacing="1"
          style={{ transform: `rotate(${live ? heading : 0}deg)`, transformOrigin: `${polar(facingAz, R + 20).x}px ${polar(facingAz, R + 20).y}px` }}
        >
          SEA
        </text>
        {/* altitude rings + ticks */}
        {[30, 60].map((a) => (
          <circle key={a} cx="100" cy="100" r={altR(a)} fill="none" stroke="#ffffff12" strokeDasharray="2 3" />
        ))}
        {Array.from({ length: 36 }, (_, i) => {
          const a = polar(i * 10, R);
          const b = polar(i * 10, R - (i % 9 === 0 ? 9 : 4));
          return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={i % 9 === 0 ? "#ffffffaa" : "#ffffff40"} strokeWidth={i % 9 === 0 ? 1.5 : 1} />;
        })}
        {(["N", "E", "S", "W"] as const).map((l, i) => {
          const p = polar(i * 90, R - 17);
          return (
            <text key={l} x={p.x} y={p.y} fill={l === "N" ? "#f2777a" : "#cfd1e3"} fontSize="10" fontWeight="600" textAnchor="middle" dominantBaseline="middle" style={{ transform: `rotate(${live ? heading : 0}deg)`, transformOrigin: `${p.x}px ${p.y}px` }}>
              {l}
            </text>
          );
        })}
        {/* sun path for the first hour */}
        <path d={pathD} fill="none" stroke="#ffd27a" strokeWidth="1.5" strokeDasharray="1 3" strokeLinecap="round" opacity="0.8" />
        {path.slice(1).map((p) => {
          const q = polar(p.az, altR(p.alt));
          return <circle key={p.min} cx={q.x} cy={q.y} r="2" fill="#ffd27a" opacity="0.7" />;
        })}
        {/* sunrise point */}
        <line x1="100" y1="100" x2={sun.x} y2={sun.y} stroke="#ffd27a" strokeWidth="1" opacity="0.35" />
        <circle cx={sun.x} cy={sun.y} r="16" fill="url(#dial-sun)" />
        <circle cx={sun.x} cy={sun.y} r="5.5" fill="#fff1cf" />
      </g>
      {live && <path d="M100,4 L106,16 L94,16 Z" fill="#ffffff" />}
      {live && <circle cx="100" cy="100" r="3" fill="#ffffff" />}
    </svg>
  );
}

/* ───────────── card on the spot page ───────────── */

export function WhereToLook({ d }: { d: SpotScore }) {
  const [open, setOpen] = useState(false);
  const path = useMemo(() => sunPath(d.sunrise, d.lat, d.lon), [d.sunrise, d.lat, d.lon]);
  const hour = path[path.length - 1];
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <Dial sunriseAz={d.sunrise_az} facingAz={d.facing_az} path={path} className="on-sky size-44 shrink-0 drop-shadow-[0_10px_30px_#0006]" />
      <div className="flex min-w-0 flex-col gap-3">
        <p className="text-lg leading-snug">
          The sun comes up at <b className="font-semibold text-ember">{bearingText(d.sunrise_az)}</b>, {seaGuidance(d.sunrise_az, d.facing_az)}.
        </p>
        <p className="text-sm text-mist-300">
          Stand at the water&apos;s edge facing the sea and look {seaGuidance(d.sunrise_az, d.facing_az) === "straight out to sea" ? "straight ahead" : "that way"}. An hour later it&apos;s {Math.round(hour.alt)}° up and has
          moved {Math.round(Math.abs(turn(hour.az, d.sunrise_az)))}° to the {turn(hour.az, d.sunrise_az) > 0 ? "right" : "left"}.
        </p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex w-fit items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-medium text-ink-950 transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun"
        >
          <Compass size={17} aria-hidden /> Open live compass
        </button>
      </div>
      <AnimatePresence>{open && <LiveCompass d={d} path={path} onClose={() => setOpen(false)} />}</AnimatePresence>
    </div>
  );
}

/* ───────────── live compass overlay ───────────── */

type Status = "idle" | "asking" | "live" | "denied" | "unsupported";

interface IOSOrientationEvent extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
}

function LiveCompass({ d, path, onClose }: { d: SpotScore; path: PathPoint[]; onClose: () => void }) {
  const [status, setStatus] = useState<Status>("idle");
  const [heading, setHeading] = useState<number | null>(null);
  const [pitch, setPitch] = useState(0);
  const [camera, setCamera] = useState<"off" | "starting" | "on" | "error">("off");
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const smooth = useRef<{ s: number; c: number } | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const wasAligned = useRef(false);
  const deniedHint = useRef(false);
  const now = useNow();

  const onReading = useCallback((h: number, beta: number) => {
    // Circular low-pass filter so the dial doesn't jitter.
    const r = (h * Math.PI) / 180;
    const k = 0.25;
    const prev = smooth.current ?? { s: Math.sin(r), c: Math.cos(r) };
    const next = { s: prev.s + k * (Math.sin(r) - prev.s), c: prev.c + k * (Math.cos(r) - prev.c) };
    smooth.current = next;
    setHeading(((Math.atan2(next.s, next.c) * 180) / Math.PI + 360) % 360);
    setPitch(pitchFromBeta(beta));
    setStatus("live");
  }, []);

  const start = useCallback(async () => {
    setStatus("asking");
    const DOE = (typeof window !== "undefined" ? window.DeviceOrientationEvent : undefined) as
      | (typeof DeviceOrientationEvent & { requestPermission?: () => Promise<"granted" | "denied"> })
      | undefined;
    if (!DOE) return setStatus("unsupported");
    deniedHint.current = false;
    if (typeof DOE.requestPermission === "function") {
      // Some browsers say "denied" yet still send readings, so keep listening and decide on timeout.
      try {
        deniedHint.current = (await DOE.requestPermission()) !== "granted";
      } catch {
        deniedHint.current = true;
      }
    }
    // Readings arrive through the listener effect below; it gives up after 2.5 s of silence.
  }, []);

  // Listen to sensors once the user has tapped Start.
  useEffect(() => {
    if (status !== "asking" && status !== "live") return;
    const angle = () => screen.orientation?.angle ?? 0;
    const onAbs = (e: DeviceOrientationEvent) => {
      if (e.alpha == null || e.beta == null || e.gamma == null) return;
      onReading(headingFromOrientation(e.alpha, e.beta, e.gamma, angle()), e.beta);
    };
    const onRel = (e: IOSOrientationEvent) => {
      if (e.webkitCompassHeading == null || e.beta == null) return; // iOS only; plain alpha isn't tied to north
      onReading((e.webkitCompassHeading + angle()) % 360, e.beta);
    };
    window.addEventListener("deviceorientationabsolute", onAbs as EventListener);
    window.addEventListener("deviceorientation", onRel as EventListener);
    const timer = status === "asking" ? setTimeout(() => setStatus((s) => (s === "asking" ? (deniedHint.current ? "denied" : "unsupported") : s)), 2500) : undefined;
    return () => {
      window.removeEventListener("deviceorientationabsolute", onAbs as EventListener);
      window.removeEventListener("deviceorientation", onRel as EventListener);
      clearTimeout(timer);
    };
  }, [status, onReading]);

  // Haptic tick when you line up with the sunrise.
  const t = heading == null ? null : turn(d.sunrise_az, heading);
  const aligned = t != null && Math.abs(t) <= ALIGNED;
  useEffect(() => {
    if (aligned && !wasAligned.current) navigator.vibrate?.(35);
    wasAligned.current = aligned;
  }, [aligned]);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
  }, []);

  async function toggleCamera() {
    if (camera === "on" || camera === "starting") {
      stopCamera();
      setCamera("off");
      return;
    }
    setCamera("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCamera("on");
    } catch {
      setCamera("error");
    }
  }

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      stopCamera();
    };
  }, [onClose, stopCamera]);

  const sunrise = new Date(d.sunrise);
  const cam = camera === "on" && heading != null;
  const marks = cam
    ? path.map((p) => ({ p, pos: projectToCamera(p.az, p.alt, heading, pitch, CAMERA_FOV) })).filter((m): m is { p: PathPoint; pos: { x: number; y: number } } => !!m.pos)
    : [];
  const horizonY = 0.5 + pitch / CAMERA_FOV.v;

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={`Sunrise compass for ${d.name}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="on-sky fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#070914] text-mist-100"
    >
      {/* camera feed */}
      <video ref={videoRef} playsInline muted className={`absolute inset-0 h-full w-full object-cover transition-opacity ${camera === "on" ? "opacity-100" : "opacity-0"}`} />
      {camera === "on" && <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/60" />}
      {!cam && <div aria-hidden className="absolute inset-0 bg-[radial-gradient(80%_55%_at_50%_40%,#2a2066_0%,transparent_70%)]" />}

      {/* AR overlay */}
      {cam && (
        <div aria-hidden className="pointer-events-none absolute inset-0">
          {horizonY > 0 && horizonY < 1 && (
            <div className="absolute inset-x-0 border-t border-dashed border-white/50" style={{ top: `${horizonY * 100}%` }}>
              <span className="absolute right-3 -translate-y-full pb-1 text-[11px] text-white/70">horizon</span>
            </div>
          )}
          {marks.map(({ p, pos }) => (
            <div key={p.min} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${pos.x * 100}%`, top: `${pos.y * 100}%` }}>
              {p.min === 0 ? (
                <div className="flex flex-col items-center gap-1">
                  <div className="size-14 rounded-full border-2 border-sun shadow-[0_0_40px_10px_#ffd27a88]" style={{ background: "radial-gradient(circle,#fff6dc 0%,#ffd27a66 45%,transparent 70%)" }} />
                  <span className="rounded-full bg-black/50 px-2 py-0.5 text-xs font-medium text-white">Sunrise {formatTime(sunrise)}</span>
                </div>
              ) : (
                <div className="flex flex-col items-center">
                  <div className="size-3 rounded-full bg-sun/80 shadow-[0_0_12px_#ffd27a]" />
                  <span className="mt-0.5 text-[10px] text-white/80">+{p.min}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* top bar */}
      <header className="relative flex items-start justify-between gap-3 p-4 pt-[max(env(safe-area-inset-top),16px)]">
        <div className="min-w-0">
          <p className="truncate font-display text-xl text-white">{d.name}</p>
          <p className="text-sm text-white/75">
            Sunrise {formatTime(sunrise)}
            {now && <> · {countdown(sunrise, now)}</>}
          </p>
        </div>
        <button ref={closeRef} type="button" onClick={onClose} aria-label="Close compass" className="grid size-10 shrink-0 place-items-center rounded-full bg-black/40 text-white backdrop-blur hover:bg-black/60">
          <X size={18} />
        </button>
      </header>

      {/* dial */}
      <div className="relative flex flex-1 items-center justify-center px-6">
        {!cam && <Dial sunriseAz={d.sunrise_az} facingAz={d.facing_az} path={path} heading={heading ?? undefined} className="w-full max-w-[22rem]" />}
      </div>

      {/* guidance */}
      <footer className="relative flex flex-col items-center gap-4 p-5 pb-[max(env(safe-area-inset-bottom),20px)] text-center">
        <div aria-live="polite" className="min-h-16">
          {status === "live" && t != null ? (
            aligned ? (
              <p className="inline-flex items-center gap-2 font-display text-2xl text-sun">
                <CircleCheck size={24} aria-hidden /> You&apos;re facing the sunrise
              </p>
            ) : (
              <p className="inline-flex items-center gap-2 font-display text-2xl text-white">
                {t < 0 && <ArrowLeft size={24} aria-hidden />}
                Turn {Math.abs(Math.round(t))}° {t > 0 ? "right" : "left"}
                {t > 0 && <ArrowRight size={24} aria-hidden />}
              </p>
            )
          ) : status === "unsupported" ? (
            <p className="max-w-sm text-sm text-white/80">No compass on this device. Open this page on your phone, or use the dial: the sun rises {seaGuidance(d.sunrise_az, d.facing_az)}.</p>
          ) : status === "denied" ? (
            <p className="max-w-sm text-sm text-white/80">Motion access was blocked. Allow it in your browser settings for this site, then try again.</p>
          ) : (
            <p className="max-w-sm text-sm text-white/80">
              Sunrise is at <b className="text-white">{bearingText(d.sunrise_az)}</b>, {seaGuidance(d.sunrise_az, d.facing_az)}.
            </p>
          )}
          {status === "live" && heading != null && (
            <p className="mt-1 font-mono text-xs text-white/60">
              Facing {bearingText(heading)} · target {bearingText(d.sunrise_az)}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          {status !== "live" && status !== "unsupported" && (
            <button
              type="button"
              onClick={start}
              disabled={status === "asking"}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-magenta to-ember px-5 py-3 text-sm font-semibold text-night disabled:opacity-60"
            >
              <Compass size={17} aria-hidden /> {status === "asking" ? "Finding north…" : status === "denied" ? "Try again" : "Start compass"}
            </button>
          )}
          {status === "live" && (
            <button type="button" onClick={toggleCamera} className="inline-flex items-center gap-2 rounded-full bg-black/40 px-4 py-3 text-sm text-white backdrop-blur hover:bg-black/60">
              {camera === "on" ? <CameraOff size={17} aria-hidden /> : <Camera size={17} aria-hidden />}
              {camera === "on" ? "Hide camera" : camera === "starting" ? "Opening camera…" : "Show through camera"}
            </button>
          )}
        </div>
        {camera === "error" && <p className="text-xs text-bad">Couldn&apos;t open the camera. Check the camera permission for this site.</p>}
        {status === "live" && <p className="text-[11px] text-white/50">Phone compasses can be off by 10–20°. If it drifts, move your phone in a figure 8. Positions are approximate.</p>}
      </footer>
    </motion.div>
  );
}
