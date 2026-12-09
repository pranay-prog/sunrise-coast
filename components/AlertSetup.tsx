"use client";

import { Check, ChevronDown, Search, Send } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { THRESHOLDS } from "@/lib/alerts";
import { LABEL_COLOR } from "@/lib/palette";
import { REGION_LABEL, SPOTS, type Region } from "@/lib/spots-data";
import { useSavedSpots } from "./SaveButton";

const MAX = 12;
const REGIONS: Region[] = ["north", "central", "south"];

export function AlertSetup({ botName }: { botName: string | null }) {
  const params = useSearchParams();
  const saved = useSavedSpots();
  const fromUrl = params.get("spot");
  const [picked, setPicked] = useState<string[] | null>(null);
  const initial = useMemo(() => [...new Set([fromUrl, ...saved].filter((s): s is string => !!s && SPOTS.some((x) => x.slug === s)))].slice(0, MAX), [fromUrl, saved]);
  const spots = picked ?? initial;

  const [threshold, setThreshold] = useState<number>(65);
  const [morning, setMorning] = useState(true);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<{ token: string; url: string | null } | null>(null);

  function toggle(slug: string) {
    setLink(null);
    setPicked((cur) => {
      const base = cur ?? initial;
      if (base.includes(slug)) return base.filter((s) => s !== slug);
      return base.length >= MAX ? base : [...base, slug];
    });
  }

  async function connect() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spots, threshold, morningUpdate: morning }),
      });
      const json = (await res.json()) as { token?: string; url?: string | null; error?: string };
      if (!res.ok || !json.token) throw new Error(json.error ?? "Couldn't start the subscription");
      setLink({ token: json.token, url: json.url ?? null });
      if (json.url) window.open(json.url, "_blank", "noopener");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const q = query.trim().toLowerCase();
  const names = spots.map((s) => SPOTS.find((x) => x.slug === s)!.name);
  const t = THRESHOLDS.find((x) => x.value === threshold)!;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <div className="flex flex-col gap-6">
        {/* 1. Spots */}
        <section aria-labelledby="pick" className="rounded-[1.75rem] border border-white/8 bg-ink-900/70 p-5">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 id="pick" className="font-display text-xl">
              1. Your beaches
            </h2>
            <span className="tabular text-xs text-mist-400" aria-live="polite">
              {spots.length} of {MAX}
            </span>
          </div>
          <label className="mb-4 flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-2 text-sm focus-within:border-white/30">
            <Search size={16} className="text-mist-400" aria-hidden />
            <span className="sr-only">Search beaches</span>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search beaches" className="w-full bg-transparent outline-none placeholder:text-mist-400" />
          </label>
          <div className="flex flex-col gap-2">
            {REGIONS.map((r) => {
              const list = SPOTS.filter((s) => s.region === r && (!q || s.name.toLowerCase().includes(q) || s.state.toLowerCase().includes(q)));
              if (!list.length) return null;
              return (
                <details key={r + (q ? ":q" : "")} open={!!q || !initial.length || list.some((s) => initial.includes(s.slug))} className="group">
                  <summary className="mb-2 flex cursor-pointer list-none items-center justify-between gap-2 rounded-lg py-1 text-xs uppercase tracking-wider text-mist-400 hover:text-mist-200 [&::-webkit-details-marker]:hidden">
                    <span>
                      {REGION_LABEL[r]}
                      {(() => {
                        const n = list.filter((s) => spots.includes(s.slug)).length;
                        return n ? <span className="ml-2 normal-case tracking-normal text-ember">{n} chosen</span> : null;
                      })()}
                    </span>
                    <ChevronDown size={16} aria-hidden className="transition group-open:rotate-180" />
                  </summary>
                  <div className="flex flex-wrap gap-2 pb-1">
                    {list.map((s) => {
                      const on = spots.includes(s.slug);
                      const full = !on && spots.length >= MAX;
                      return (
                        <button
                          key={s.slug}
                          type="button"
                          aria-pressed={on}
                          disabled={full}
                          onClick={() => toggle(s.slug)}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition disabled:opacity-35 ${
                            on ? "border-ember/60 bg-ember/15 text-mist-100" : "border-white/10 bg-white/[0.03] text-mist-300 hover:bg-white/[0.07]"
                          }`}
                        >
                          {on && <Check size={14} className="text-ember" aria-hidden />}
                          {s.name}
                        </button>
                      );
                    })}
                  </div>
                </details>
              );
            })}
          </div>
        </section>

        {/* 2. Threshold */}
        <section aria-labelledby="when" className="rounded-[1.75rem] border border-white/8 bg-ink-900/70 p-5">
          <h2 id="when" className="mb-3 font-display text-xl">
            2. Only tell me when it&apos;s…
          </h2>
          <div role="radiogroup" aria-labelledby="when" className="grid gap-2 sm:grid-cols-3">
            {THRESHOLDS.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={threshold === o.value}
                onClick={() => {
                  setThreshold(o.value);
                  setLink(null);
                }}
                className={`flex flex-col items-start gap-0.5 rounded-2xl border p-3 text-left transition ${
                  threshold === o.value ? "border-white/40 bg-white/10" : "border-white/10 bg-white/[0.02] hover:bg-white/5"
                }`}
              >
                <span className="inline-flex items-center gap-2 font-medium">
                  <span aria-hidden className="size-2 rounded-full" style={{ background: LABEL_COLOR[o.label] }} />
                  {o.label}
                </span>
                <span className="text-xs text-mist-400">{o.hint}</span>
              </button>
            ))}
          </div>
          <label className="mt-4 flex cursor-pointer items-center justify-between gap-4 rounded-2xl bg-white/[0.03] p-3">
            <span>
              <span className="block text-sm">4 AM update</span>
              <span className="block text-xs text-mist-400">A second message only if the forecast changed overnight.</span>
            </span>
            <input
              type="checkbox"
              checked={morning}
              onChange={(e) => {
                setMorning(e.target.checked);
                setLink(null);
              }}
              className="peer sr-only"
            />
            <span aria-hidden className="relative h-6 w-11 shrink-0 rounded-full bg-white/15 transition peer-checked:bg-ember peer-focus-visible:outline-2 peer-focus-visible:outline-sun after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-5" />
          </label>
        </section>
      </div>

      {/* 3. Preview + connect */}
      <aside className="flex flex-col gap-4 lg:sticky lg:top-6 lg:self-start">
        <section aria-label="Message preview" className="on-sky overflow-hidden rounded-[1.75rem] border border-white/8 bg-[#0e1621]">
          <header className="flex items-center gap-3 border-b border-white/5 bg-[#17212b] px-4 py-3">
            <span aria-hidden className="grid size-9 place-items-center rounded-full bg-gradient-to-b from-magenta to-ember text-sm">🌅</span>
            <span>
              <span className="block text-sm font-medium">Sunrise Coast</span>
              <span className="block text-[11px] text-mist-400">bot · example at 9:00 PM</span>
            </span>
          </header>
          <div className="min-h-44 p-4">
            <AnimatePresence mode="popLayout">
              {names.length ? (
                <motion.div key={names.join() + threshold + morning} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="max-w-[92%] rounded-2xl rounded-bl-md bg-[#182533] p-3 text-[13px] leading-relaxed text-[#e9eef3]">
                  <p className="font-semibold">🌅 Tomorrow&apos;s sunrise is worth it</p>
                  <p className="mt-2">
                    {t.label === "Epic" ? "🔥" : t.label === "Great" ? "✨" : "🌤"} <b className="text-[#6ab3f3]">{names[0]}</b> <b>{Math.min(97, threshold + 12)}</b> · {t.label === "Good" ? "Great" : t.label}
                  </p>
                  <p className="text-[12px] text-[#9fb3c8]">Sun visible 84% · sunrise 6:12 AM · arrive by 5:40 AM</p>
                  {morning && <p className="mt-2 text-[12px] italic text-[#9fb3c8]">I&apos;ll message again around 4 AM only if this changes.</p>}
                  <p className="mt-1 text-right text-[10px] text-[#6d8299]">21:00</p>
                </motion.div>
              ) : (
                <p className="text-sm text-mist-400">Pick at least one beach to see what you&apos;ll get.</p>
              )}
            </AnimatePresence>
          </div>
        </section>

        <button
          type="button"
          onClick={connect}
          disabled={!spots.length || busy}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-[#2aabee] px-5 py-3.5 text-sm font-semibold text-snow shadow-[0_10px_30px_-10px_#2aabee] transition enabled:hover:brightness-110 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun"
        >
          <Send size={17} aria-hidden /> {busy ? "Starting…" : "Connect Telegram"}
        </button>
        <p className="text-center text-xs text-mist-400">Opens Telegram. Tap Start and you&apos;re done. Send /stop any time.</p>

        {error && (
          <p role="alert" className="rounded-xl bg-bad/10 px-3 py-2 text-sm text-bad">
            {error}
          </p>
        )}
        {link && (
          <div role="status" className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm">
            {link.url ? (
              <>
                <p>
                  Telegram should have opened. Didn&apos;t?{" "}
                  <a href={link.url} target="_blank" rel="noopener noreferrer" className="text-[#6ab3f3] underline">
                    Open the bot
                  </a>
                  .
                </p>
                <p className="mt-2 text-xs text-mist-400">
                  Or send <code className="font-mono text-mist-200">/start {link.token}</code> to @{botName}. The link works for one hour.
                </p>
              </>
            ) : (
              <>
                <p className="text-warn">The Telegram bot isn&apos;t configured on this server yet.</p>
                <p className="mt-2 text-xs text-mist-400">
                  Your choices are saved for an hour as <code className="font-mono text-mist-200">/start {link.token}</code>. See README → Alerts to set up the bot.
                </p>
              </>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
