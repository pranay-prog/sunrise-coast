import { confidenceLabel, LABEL_COLOR, scoreColor, skyGradient } from "@/lib/palette";
import type { ScoreLabel } from "@/lib/scoring/types";

/** Label pill. Colour is never the only signal: the word is always there. */
export function LabelPill({ label, className = "" }: { label: ScoreLabel; className?: string }) {
  const c = LABEL_COLOR[label];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium tracking-wide ${className}`}
      style={{ color: c, background: `${c}1f`, boxShadow: `inset 0 0 0 1px ${c}40` }}
    >
      <span aria-hidden className="size-1.5 rounded-full" style={{ background: c }} />
      {label}
    </span>
  );
}

export function ScoreNumber({ score, size = "md" }: { score: number; size?: "sm" | "md" | "lg" | "xl" }) {
  const cls = {
    sm: "text-2xl",
    md: "text-4xl",
    lg: "text-6xl",
    xl: "text-[6.5rem] leading-[0.85] sm:text-[8rem]",
  }[size];
  return (
    <span className={`font-display tabular font-light tracking-tight ${cls}`} style={{ fontVariationSettings: '"opsz" 144, "SOFT" 100' }}>
      {score}
      <span className="sr-only"> out of 100</span>
    </span>
  );
}

/** Small square swatch of the predicted sky. */
export function SkySwatch({ score, className = "" }: { score: number; className?: string }) {
  return <span aria-hidden className={`grain relative block overflow-hidden ${className}`} style={{ background: skyGradient(score) }} />;
}

export function ScoreBar({ score }: { score: number }) {
  return (
    <span aria-hidden className="block h-1 w-full overflow-hidden rounded-full bg-white/8">
      <span className="block h-full rounded-full" style={{ width: `${Math.max(4, score)}%`, background: scoreColor(score) }} />
    </span>
  );
}

export function ConfidenceBadge({ confidence }: { confidence: number }) {
  const l = confidenceLabel(confidence);
  const dots = l === "High" ? 3 : l === "Medium" ? 2 : 1;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-mist-300" title={`Confidence ${Math.round(confidence * 100)}%`}>
      <span aria-hidden className="flex gap-0.5">
        {[0, 1, 2].map((i) => (
          <span key={i} className={`h-2.5 w-1 rounded-full ${i < dots ? "bg-mist-200" : "bg-white/15"}`} />
        ))}
      </span>
      {l} confidence
    </span>
  );
}
