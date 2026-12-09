"use client";

/** Browser-only helpers backed by localStorage. */
const KEY_DEVICE = "sc.device";
const KEY_SAVED = "sc.saved";
const KEY_RATED = "sc.rated";

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode */
  }
}

export function deviceId(): string {
  let id = safeGet(KEY_DEVICE);
  if (!id) {
    id = crypto.randomUUID();
    safeSet(KEY_DEVICE, id);
  }
  return id;
}

export function savedSpots(): string[] {
  try {
    return JSON.parse(safeGet(KEY_SAVED) ?? "[]") as string[];
  } catch {
    return [];
  }
}

export function toggleSaved(slug: string): string[] {
  const cur = savedSpots();
  const next = cur.includes(slug) ? cur.filter((s) => s !== slug) : [slug, ...cur];
  safeSet(KEY_SAVED, JSON.stringify(next));
  window.dispatchEvent(new Event("sc:saved"));
  return next;
}

/** Dates (YYYY-MM-DD) on which this device rated any sunrise. */
export function ratedDates(): string[] {
  try {
    return JSON.parse(safeGet(KEY_RATED) ?? "[]") as string[];
  } catch {
    return [];
  }
}

export function recordRating(date: string): { streak: number; total: number } {
  const set = new Set(ratedDates());
  set.add(date);
  const dates = [...set].sort();
  safeSet(KEY_RATED, JSON.stringify(dates));
  // Consecutive-day streak ending at `date`.
  let streak = 0;
  const d = new Date(`${date}T00:00:00Z`);
  while (set.has(d.toISOString().slice(0, 10))) {
    streak++;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return { streak, total: dates.length };
}
