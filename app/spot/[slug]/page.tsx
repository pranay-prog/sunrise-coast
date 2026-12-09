import { ChevronLeft, Info, MapPin, TriangleExclamationPoint } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { RateButton } from "@/components/RateSheet";
import { SaveButton } from "@/components/SaveButton";
import { SkySkeleton } from "@/components/Skeletons";
import { Card, SpotView } from "@/components/SpotView";
import { getSpotForecast, getSpotRatings } from "@/lib/data";
import { compass } from "@/lib/palette";
import { REGION_LABEL, SPOTS, SPOTS_BY_SLUG, type Spot } from "@/lib/spots-data";
import { photoUrl } from "@/lib/supabase";
import { addDays, dayLabel, istDate, istHour, nextSunriseDate, shortDay } from "@/lib/time";

export function generateStaticParams() {
  return SPOTS.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: PageProps<"/spot/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const spot = SPOTS_BY_SLUG.get(slug);
  if (!spot) return {};
  return {
    title: `${spot.name} sunrise forecast`,
    description: `Will tomorrow's sunrise at ${spot.name}, ${spot.state} be worth waking up for? Cloud layers, haze and timing.`,
    openGraph: { images: [{ url: `/api/og?spot=${slug}`, width: 1200, height: 630 }] },
  };
}

export default function SpotPage({ params }: PageProps<"/spot/[slug]">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 pt-5 sm:px-6 sm:pt-8">
          <div className="h-14" />
          <SkySkeleton className="h-96" />
        </div>
      }
    >
      <SpotBody params={params} />
    </Suspense>
  );
}

async function SpotBody({ params }: { params: PageProps<"/spot/[slug]">["params"] }) {
  const { slug } = await params;
  const spot = SPOTS_BY_SLUG.get(slug);
  if (!spot) notFound();

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 pt-5 sm:px-6 sm:pt-8">
      <header className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2">
          <Link href="/" aria-label="Back" className="mt-1 rounded-full p-1.5 text-mist-300 hover:bg-white/5">
            <ChevronLeft size={20} />
          </Link>
          <div>
            <h1 className="font-display text-3xl leading-tight sm:text-4xl">{spot.name}</h1>
            <p className="text-sm text-mist-400">
              {REGION_LABEL[spot.region].includes(spot.state) ? REGION_LABEL[spot.region] : `${spot.state} · ${REGION_LABEL[spot.region]}`}
            </p>
          </div>
        </div>
        <SaveButton slug={spot.slug} name={spot.name} />
      </header>

      <Suspense fallback={<SkySkeleton className="h-96" />}>
        <Forecast spot={spot} />
      </Suspense>

      <div className="grid gap-5 lg:grid-cols-2">
        <AboutCard spot={spot} />
        <Suspense fallback={<SkySkeleton className="h-48 !rounded-[1.75rem]" />}>
          <Community spot={spot} />
        </Suspense>
      </div>
    </div>
  );
}

async function Forecast({ spot }: { spot: Spot }) {
  await connection();
  const now = new Date();
  const days = await getSpotForecast(spot.slug, nextSunriseDate(now));
  if (!days.length) {
    return <p className="rounded-3xl border border-white/10 bg-ink-900 p-6 text-mist-300">No forecast for this spot yet. It appears after the next forecast run.</p>;
  }
  const dayNames = days.map((d) => {
    const l = dayLabel(d.target_date, now);
    return l === "This morning" ? "Today" : l === "Tomorrow" ? l : shortDay(d.target_date);
  });
  return <SpotView days={days} dayNames={dayNames} />;
}

function AboutCard({ spot }: { spot: Spot }) {
  return (
    <Card title="About this spot">
      <dl className="flex flex-col gap-3 text-sm">
        <div className="flex gap-3">
          <dt className="w-24 shrink-0 text-mist-400">Faces</dt>
          <dd>
            {spot.facingAz}° {compass(spot.facingAz)} (open sea horizon)
          </dd>
        </div>
        {spot.notes && (
          <div className="flex gap-3">
            <dt className="w-24 shrink-0 text-mist-400">Notes</dt>
            <dd>{spot.notes}</dd>
          </div>
        )}
        {spot.horizonNote && (
          <div className="flex gap-3">
            <dt className="w-24 shrink-0 text-mist-400">Horizon</dt>
            <dd className="flex items-start gap-1.5">
              <Info size={15} className="mt-0.5 shrink-0 text-lavender" aria-hidden />
              {spot.horizonNote}
            </dd>
          </div>
        )}
        {spot.safetyNote && (
          <div className="flex gap-3">
            <dt className="w-24 shrink-0 text-mist-400">Safety</dt>
            <dd className="flex items-start gap-1.5">
              <TriangleExclamationPoint size={15} className="mt-0.5 shrink-0 text-warn" aria-hidden />
              {spot.safetyNote}
            </dd>
          </div>
        )}
      </dl>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <a
          href={`https://www.google.com/maps/dir/?api=1&destination=${spot.lat},${spot.lon}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10"
        >
          <MapPin size={16} aria-hidden /> Directions
        </a>
        {!spot.verified && <span className="text-xs text-mist-400">Location not yet verified on the ground</span>}
      </div>
    </Card>
  );
}

async function Community({ spot }: { spot: Spot }) {
  await connection();
  const now = new Date();
  const today = istDate(now);
  const rateDate = istHour(now) >= 5 ? today : addDays(today, -1);
  const ratings = await getSpotRatings(spot.slug);
  const photos = ratings.filter((r) => r.photo_path);

  return (
    <Card title="From people who were there">
      <div className="flex flex-col gap-4">
        {ratings.length === 0 ? (
          <p className="text-sm text-mist-300">No reports yet. Be the first: every rating trains the forecast.</p>
        ) : (
          <>
            {photos.length > 0 && (
              <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1">
                {photos.map((r) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={r.photo_path}
                    src={photoUrl(r.photo_path!)}
                    alt={`Sunrise at ${spot.name} on ${shortDay(r.date)}, rated ${r.stars} of 5`}
                    className="h-28 w-36 shrink-0 rounded-2xl object-cover"
                    loading="lazy"
                  />
                ))}
              </div>
            )}
            <ul className="flex flex-col divide-y divide-white/5 text-sm">
              {ratings.slice(0, 6).map((r) => (
                <li key={r.created_at} className="flex items-center justify-between py-2">
                  <span className="text-mist-300">{shortDay(r.date)}</span>
                  <span>{r.sun_visible ? "Sun seen" : "Sun hidden"}</span>
                  <span aria-label={`${r.stars} of 5`} className="tracking-widest text-ember">
                    {"●".repeat(r.stars)}
                    <span className="text-white/15">{"●".repeat(5 - r.stars)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="flex flex-col gap-2 rounded-2xl bg-white/[0.03] p-4">
          <p className="text-sm text-mist-300">Were you at {spot.name} this morning?</p>
          <RateButton slug={spot.slug} name={spot.name} date={rateDate} />
        </div>
      </div>
    </Card>
  );
}
