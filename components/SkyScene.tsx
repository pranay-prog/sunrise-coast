"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { skyGradient, skyStops } from "@/lib/palette";

/**
 * The predicted sky as a scene: gradient sky, a sun on the horizon whose
 * brightness follows P(sun visible), a horizon cloud bank when it's likely to
 * be blocked, and the sea below with a reflection.
 */
export function SkyScene({ score, pSun, sceneKey }: { score: number; pSun: number; sceneKey: string }) {
  const reduce = useReducedMotion();
  const stops = skyStops(score);
  const block = Math.max(0, 1 - pSun);
  return (
    <div aria-hidden className="grain absolute inset-0 overflow-hidden">
      <AnimatePresence initial={false}>
        <motion.div
          key={sceneKey}
          className="absolute inset-0"
          style={{ background: skyGradient(score) }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.8 }}
        />
      </AnimatePresence>

      {/* Sun on the horizon */}
      <motion.div
        className="absolute left-1/2 top-[68%] size-44 -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{ background: `radial-gradient(circle, #fff4d6 0%, #ffd27a 18%, ${stops[3]}aa 38%, transparent 68%)` }}
        animate={{ opacity: 0.25 + 0.75 * pSun, scale: reduce ? 1 : [1, 1.04, 1] }}
        transition={{ opacity: { duration: 0.8 }, scale: { duration: 6, repeat: Infinity, ease: "easeInOut" } }}
      />
      <div
        className="absolute left-1/2 top-[68%] size-9 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#fff1cf]"
        style={{ opacity: 0.35 + 0.65 * pSun, boxShadow: "0 0 40px 8px #ffd27a99" }}
      />

      {/* Horizon cloud bank, thicker when the sun is likely hidden */}
      <motion.div
        className="absolute inset-x-[-10%] top-[60%] h-[16%] rounded-[50%] blur-xl"
        style={{ background: "linear-gradient(180deg, #3a4260, #252b42)" }}
        animate={{ opacity: block * 0.95 }}
        transition={{ duration: 0.8 }}
      />

      {/* Sea */}
      <div className="absolute inset-x-0 bottom-0 top-[68%]" style={{ background: `linear-gradient(180deg, ${stops[2]}66 0%, #070912 70%)` }} />
      <div
        className="absolute left-1/2 top-[68%] h-[32%] w-16 -translate-x-1/2"
        style={{
          opacity: 0.15 + 0.5 * pSun,
          background: "repeating-linear-gradient(180deg, #ffd27acc 0 2px, transparent 2px 7px)",
          maskImage: "linear-gradient(180deg, #000, transparent 85%)",
        }}
      />
      <div className="absolute inset-x-0 top-[68%] h-px bg-snow/25" />
    </div>
  );
}
