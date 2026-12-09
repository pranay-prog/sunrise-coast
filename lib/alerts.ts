/**
 * Alert rules (pure functions, unit-tested).
 *
 *  Evening (≈9 PM IST): one message listing the subscriber's spots that score
 *  at or above their threshold for tomorrow. Silent if none qualify. The
 *  scores of all their spots are logged either way, as the baseline.
 *
 *  Morning (≈4 AM IST, opt-in): only if something changed since the evening:
 *  a spot fell below the threshold, a new one crossed it, or a score moved by
 *  10+ points. Otherwise silent.
 */
import { arriveBy } from "./copy";
import type { ScoreLabel } from "./scoring/types";
import { formatTime, shortDay } from "./time";

export const THRESHOLDS = [
  { value: 45, label: "Good", hint: "45+ · most decent mornings" },
  { value: 65, label: "Great", hint: "65+ · clearly worth it" },
  { value: 85, label: "Epic", hint: "85+ · rare, unmissable" },
] as const;

export const MORNING_CHANGE = 10;

export interface Subscription {
  chat_id: number;
  spots: string[];
  threshold: number;
  morning_update: boolean;
}

/** The subset of a score an alert needs. */
export interface AlertScore {
  slug: string;
  name: string;
  colour: number;
  label: ScoreLabel;
  p_sun: number;
  sunrise: string;
  peak_start: string;
}

/** Logged after the evening run: every subscribed spot's score, and which ones were alerted. */
export interface EveningPayload {
  scores: Record<string, number>;
  alerted: string[];
}

const EMOJI: Record<ScoreLabel, string> = { Epic: "🔥", Great: "✨", Good: "🌤", Fair: "☁️", Poor: "🌫" };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function spotLink(site: string | null, slug: string, text: string) {
  return site ? `<a href="${site}/spot/${slug}">${esc(text)}</a>` : esc(text);
}

export function composeEvening(
  sub: Subscription,
  scores: AlertScore[],
  date: string,
  site: string | null,
): { text: string | null; payload: EveningPayload } {
  const mine = scores.filter((s) => sub.spots.includes(s.slug));
  const hits = mine.filter((s) => s.colour >= sub.threshold).sort((a, b) => b.colour - a.colour);
  const payload: EveningPayload = {
    scores: Object.fromEntries(mine.map((s) => [s.slug, s.colour])),
    alerted: hits.map((s) => s.slug),
  };
  if (!hits.length) return { text: null, payload };

  const lines = hits.map(
    (s) =>
      `${EMOJI[s.label]} <b>${spotLink(site, s.slug, s.name)} ${s.colour}</b> · ${s.label}\n` +
      `     Sun visible ${Math.round(s.p_sun * 100)}% · sunrise ${formatTime(s.sunrise)} · arrive by ${formatTime(arriveBy(s.peak_start))}`,
  );
  const head = hits.length === 1 ? `🌅 <b>Tomorrow's sunrise is worth it</b> · ${shortDay(date)}` : `🌅 <b>${hits.length} of your spots look good tomorrow</b> · ${shortDay(date)}`;
  const tail = sub.morning_update ? "\n\n<i>I'll message again around 4 AM only if this changes.</i>" : "";
  return { text: `${head}\n\n${lines.join("\n\n")}${tail}`, payload };
}

export function composeMorning(sub: Subscription, scores: AlertScore[], evening: EveningPayload | null, site: string | null): string | null {
  if (!sub.morning_update) return null;
  const mine = scores.filter((s) => sub.spots.includes(s.slug));
  const lines: string[] = [];
  for (const s of mine.sort((a, b) => b.colour - a.colour)) {
    const was = evening?.scores[s.slug];
    const alerted = evening?.alerted.includes(s.slug) ?? false;
    const name = spotLink(site, s.slug, s.name);
    if (alerted && s.colour < sub.threshold) {
      lines.push(`⬇️ <b>${name}</b> dropped to ${s.colour} (${s.label}), was ${was}. Maybe sleep in.`);
    } else if (!alerted && s.colour >= sub.threshold) {
      lines.push(`🆕 <b>${name} ${s.colour}</b> · ${s.label}${was != null ? `, up from ${was}` : ""}. Arrive by ${formatTime(arriveBy(s.peak_start))}.`);
    } else if (alerted && was != null && Math.abs(s.colour - was) >= MORNING_CHANGE) {
      const arrow = s.colour > was ? "⬆️" : "↘️";
      lines.push(`${arrow} <b>${name} ${s.colour}</b> · ${s.label} (was ${was}). Still worth it: arrive by ${formatTime(arriveBy(s.peak_start))}.`);
    }
  }
  if (!lines.length) return null;
  return `⏰ <b>Sunrise update</b>\n\n${lines.join("\n")}`;
}

export function describeSubscription(spotNames: string[], threshold: number, morning: boolean): string {
  const t = THRESHOLDS.find((x) => x.value === threshold)?.label ?? String(threshold);
  const list = spotNames.length <= 4 ? spotNames.join(", ") : `${spotNames.slice(0, 3).join(", ")} and ${spotNames.length - 3} more`;
  return `${list}, when the score is ${t} (${threshold}+)${morning ? ", with a 4 AM update if it changes" : ""}`;
}
