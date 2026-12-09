import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { MapClient } from "@/components/MapClient";
import { SkySkeleton } from "@/components/Skeletons";
import { getForecast } from "@/lib/data";
import { addDays, dayLabel, nextSunriseDate, shortDay } from "@/lib/time";

export const metadata: Metadata = { title: "Coast map" };

export default function MapPage() {
  return (
    <>
      <h1 className="sr-only">Sunrise scores along the east coast</h1>
      <Suspense fallback={<SkySkeleton className="fixed inset-0 !rounded-none" />}>
        <MapData />
      </Suspense>
    </>
  );
}

async function MapData() {
  await connection();
  const now = new Date();
  const first = nextSunriseDate(now);
  const dates = [0, 1, 2].map((i) => addDays(first, i));
  const lists = await Promise.all(dates.map((d) => getForecast(d)));
  const forecasts = Object.fromEntries(dates.map((d, i) => [d, lists[i]]));
  const dayNames = dates.map((d) => {
    const l = dayLabel(d, now);
    return l === "This morning" ? "Today" : l === "Tomorrow" ? l : shortDay(d).split(",")[0];
  });
  return <MapClient dates={dates} dayNames={dayNames} forecasts={forecasts} />;
}
