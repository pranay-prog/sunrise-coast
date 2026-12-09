import { skyGradient } from "@/lib/palette";

/** Loading placeholders shaped like the sky they're waiting for. */
export function SkySkeleton({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`grain relative animate-shimmer overflow-hidden rounded-[2rem] ${className}`}
      style={{ background: skyGradient(30) }}
    />
  );
}

export function HomeSkeleton() {
  return (
    <div role="status" aria-label="Loading tomorrow's forecast" className="flex flex-col gap-6">
      <SkySkeleton className="h-[26rem]" />
      <div className="flex gap-3 overflow-hidden">
        {[0, 1, 2, 3].map((i) => (
          <SkySkeleton key={i} className="h-44 w-40 shrink-0 !rounded-3xl" />
        ))}
      </div>
    </div>
  );
}

export function LineSkeleton({ w = "w-full" }: { w?: string }) {
  return <div aria-hidden className={`h-3 animate-shimmer rounded-full bg-white/8 ${w}`} />;
}
