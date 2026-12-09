import type { ScoreLabel } from "./scoring/types";

/** One-line verdict for a score. */
export function verdict(label: ScoreLabel, pSun: number): string {
  switch (label) {
    case "Epic":
      return "Set the alarm. Clouds overhead should light up pink and gold.";
    case "Great":
      return "Worth waking up for: strong colour is likely.";
    case "Good":
      return "A good morning: some colour, and the sun should show.";
    case "Fair":
      return pSun >= 0.6 ? "The sun should show, but don't expect much colour." : "Patchy: you might catch a glimpse.";
    default:
      return pSun < 0.3 ? "Cloud on the horizon will probably hide the sun." : "A plain sunrise with little to light up.";
  }
}

export function arriveBy(peakStart: string): Date {
  return new Date(new Date(peakStart).getTime() - 10 * 60_000);
}
