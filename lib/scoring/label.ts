import type { ScoreLabel } from "./types";

export const LABELS: { min: number; label: ScoreLabel }[] = [
  { min: 85, label: "Epic" },
  { min: 65, label: "Great" },
  { min: 45, label: "Good" },
  { min: 25, label: "Fair" },
  { min: 0, label: "Poor" },
];

export function labelFor(colour: number): ScoreLabel {
  return (LABELS.find((l) => colour >= l.min) ?? LABELS[LABELS.length - 1]).label;
}
