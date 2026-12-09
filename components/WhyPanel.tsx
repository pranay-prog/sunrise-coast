import { CircleCheck, CircleX, TriangleExclamationPoint } from "lucide-react";
import { MODEL_LABEL, type ModelId } from "@/lib/openmeteo";
import { scoreColor } from "@/lib/palette";
import type { Factor } from "@/lib/scoring/types";

const ICON = {
  good: { Icon: CircleCheck, cls: "text-good", sr: "Helps" },
  warn: { Icon: TriangleExclamationPoint, cls: "text-warn", sr: "Watch out" },
  bad: { Icon: CircleX, cls: "text-bad", sr: "Hurts" },
} as const;

export function WhyPanel({ factors }: { factors: Factor[] }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {factors.map((f) => {
        const { Icon, cls, sr } = ICON[f.status];
        return (
          <li key={f.key} className="flex items-start gap-3 rounded-2xl bg-white/[0.03] px-3 py-2.5">
            <Icon size={18} className={`mt-0.5 shrink-0 ${cls}`} aria-hidden />
            <span className="text-sm leading-snug text-mist-100">
              <span className="sr-only">{sr}: </span>
              {f.text}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function ModelAgreement({ models, agreement }: { models: { model: ModelId; colour: number; pSun: number }[]; agreement: number }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <p className="text-sm text-mist-300">Model agreement</p>
        <p className="font-mono text-sm tabular text-mist-100">{Math.round(agreement * 100)}%</p>
      </div>
      <ul className="flex flex-col gap-2">
        {models.map((m) => (
          <li key={m.model} className="grid grid-cols-[3.5rem_1fr_4.5rem] items-center gap-3 text-xs">
            <span className="text-mist-300">{MODEL_LABEL[m.model]}</span>
            <span className="h-2 overflow-hidden rounded-full bg-white/8">
              <span className="block h-full rounded-full" style={{ width: `${Math.max(3, m.colour)}%`, background: scoreColor(m.colour) }} />
            </span>
            <span className="tabular text-right text-mist-200">
              {m.colour} · ☀{Math.round(m.pSun * 100)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
