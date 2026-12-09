"use client";

import { Camera, Flame, Sparkles, Sun, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { colourfulnessWord, prepareImage } from "@/lib/colourfulness";
import { deviceId, recordRating } from "@/lib/device";
import { PHOTO_BUCKET, supabase } from "@/lib/supabase";

interface Props {
  slug: string;
  name: string;
  date: string;
}

type Photo = { blob: Blob; colourfulness: number; preview: string };

export function RateButton(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-magenta to-ember px-5 py-3 text-sm font-semibold text-night shadow-[0_10px_30px_-10px_#ee4f8a] transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun"
      >
        <Sun size={18} aria-hidden /> I&apos;m here: rate this sunrise
      </button>
      <AnimatePresence>{open && <RateSheet {...props} onClose={() => setOpen(false)} />}</AnimatePresence>
    </>
  );
}

function RateSheet({ slug, name, date, onClose }: Props & { onClose: () => void }) {
  const router = useRouter();
  const [sunVisible, setSunVisible] = useState<boolean | null>(null);
  const [stars, setStars] = useState(0);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ streak: number; total: number } | null>(null);
  const firstRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    firstRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function onFile(f: File | undefined) {
    if (!f) return;
    setError(null);
    try {
      setPhoto(await prepareImage(f));
    } catch {
      setError("Couldn't read that photo. Try a JPEG or PNG.");
    }
  }

  async function submit() {
    if (sunVisible == null || !stars) return;
    setBusy(true);
    setError(null);
    try {
      const device = deviceId();
      let photoPath: string | null = null;
      if (photo) {
        photoPath = `ratings/${device}/${date}-${slug}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        const { error: upErr } = await supabase().storage.from(PHOTO_BUCKET).upload(photoPath, photo.blob, { contentType: "image/jpeg", upsert: false });
        if (upErr) throw new Error(`Photo upload failed: ${upErr.message}`);
      }
      const res = await fetch("/api/ratings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId: device, slug, date, sunVisible, stars, photoPath, colourfulness: photo?.colourfulness ?? null }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Couldn't save your rating");
      setDone(recordRating(date));
      if ("vibrate" in navigator) navigator.vibrate?.([10, 40, 10]);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="presentation">
      <motion.div className="absolute inset-0 bg-black/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rate-title"
        className="relative w-full max-w-md rounded-t-[2rem] border border-white/10 bg-ink-900 p-6 pb-[max(env(safe-area-inset-bottom),24px)] sm:rounded-[2rem]"
        initial={{ y: 60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 60, opacity: 0 }}
        transition={{ type: "spring", damping: 26, stiffness: 300 }}
      >
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-4 top-4 rounded-full p-2 text-mist-300 hover:bg-white/5">
          <X size={18} />
        </button>

        {done ? (
          <div className="flex flex-col items-center gap-4 py-6 text-center">
            <motion.div initial={{ scale: 0.6, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} className="grid size-20 place-items-center rounded-full bg-gradient-to-b from-sun to-coral">
              <Sun size={36} className="text-ink-950" aria-hidden />
            </motion.div>
            <h2 id="rate-title" className="font-display text-2xl">
              Thank you!
            </h2>
            <p className="text-mist-300">Your rating for {name} is in. Every report makes tomorrow&apos;s forecast sharper.</p>
            <div className="flex flex-wrap justify-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1.5 text-sm">
                <Flame size={15} className="text-ember" aria-hidden /> {done.streak}-day streak
              </span>
              {photo && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1.5 text-sm">
                  <Sparkles size={15} className="text-magenta" aria-hidden /> Your photo helps train the model
                </span>
              )}
            </div>
            <button type="button" onClick={onClose} className="mt-2 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-ink-950">
              Done
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-mist-400">This morning</p>
              <h2 id="rate-title" className="font-display text-2xl">
                How was {name}?
              </h2>
            </div>

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm text-mist-300">Could you see the sun come up?</legend>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { v: true, label: "Yes, I saw it" },
                  { v: false, label: "No, cloud" },
                ].map((o, i) => (
                  <button
                    key={o.label}
                    ref={i === 0 ? firstRef : undefined}
                    type="button"
                    aria-pressed={sunVisible === o.v}
                    onClick={() => setSunVisible(o.v)}
                    className={`rounded-2xl border px-4 py-3 text-sm transition ${
                      sunVisible === o.v ? "border-sun bg-sun/10 text-mist-100" : "border-white/10 bg-white/[0.03] text-mist-300 hover:bg-white/5"
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-2 text-sm text-mist-300">How much colour?</legend>
              <div className="flex justify-between gap-1" role="radiogroup" aria-label="Colour rating, 1 to 5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={stars === n}
                    aria-label={`${n} of 5${n === 1 ? ", dull" : n === 5 ? ", epic" : ""}`}
                    onClick={() => setStars(n)}
                    className="group flex flex-1 flex-col items-center gap-1 rounded-2xl py-2 hover:bg-white/5"
                  >
                    <Sun
                      size={30}
                      aria-hidden
                      className={`transition ${n <= stars ? "text-ember drop-shadow-[0_0_10px_#f6a96b]" : "text-white/20 group-hover:text-white/40"}`}
                      fill={n <= stars ? "currentColor" : "none"}
                    />
                    <span className="text-[10px] text-mist-400">{["Dull", "Meh", "Nice", "Great", "Epic"][n - 1]}</span>
                  </button>
                ))}
              </div>
            </fieldset>

            <div>
              <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-white/15 p-3 text-sm text-mist-300 hover:bg-white/[0.03]">
                {photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photo.preview} alt="Your sunrise photo" className="size-14 rounded-xl object-cover" />
                ) : (
                  <span className="grid size-14 place-items-center rounded-xl bg-white/5">
                    <Camera size={22} aria-hidden />
                  </span>
                )}
                <span className="flex-1">
                  {photo ? (
                    <>
                      Colourfulness <b className="text-mist-100">{photo.colourfulness}</b> · {colourfulnessWord(photo.colourfulness)}
                    </>
                  ) : (
                    "Add a photo (optional). We measure its colour to train the model."
                  )}
                </span>
                <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
              </label>
            </div>

            {error && (
              <p role="alert" className="rounded-xl bg-bad/10 px-3 py-2 text-sm text-bad">
                {error}
              </p>
            )}

            <button
              type="button"
              disabled={sunVisible == null || !stars || busy}
              onClick={submit}
              className="rounded-full bg-white px-5 py-3 text-sm font-semibold text-ink-950 transition enabled:hover:bg-mist-100 disabled:opacity-40"
            >
              {busy ? "Sending…" : "Send rating"}
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
}
