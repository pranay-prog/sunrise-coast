import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { NearMe } from "@/components/NearMe";
import { SkySkeleton } from "@/components/Skeletons";
import { addDays, dayLabel, nextSunriseDate, shortDay } from "@/lib/time";

export const metadata: Metadata = { title: "Where should I go?" };

export default function NearPage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 pt-5 sm:px-6 sm:pt-8">
      <header>
        <h1 className="font-display text-3xl sm:text-4xl">Where should I go?</h1>
        <p className="mt-1 text-mist-300">The best sunrise within driving distance, and when to leave.</p>
      </header>
      <Suspense fallback={<SkySkeleton className="h-40 !rounded-[1.75rem]" />}>
        <NearData />
      </Suspense>
    </div>
  );
}

async function NearData() {
  await connection();
  const now = new Date();
  const first = nextSunriseDate(now);
  const dates = [0, 1, 2].map((i) => addDays(first, i));
  const dayNames = dates.map((d) => {
    const l = dayLabel(d, now);
    return l === "This morning" ? "Today" : l === "Tomorrow" ? l : shortDay(d).split(",")[0];
  });
  return <NearMe dates={dates} dayNames={dayNames} />;
}
