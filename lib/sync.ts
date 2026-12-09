/**
 * When the forecast updates. Mirrors the pg_cron schedule in
 * supabase/migrations/0003_auto_sync.sql (times in IST).
 */
const SCHEDULE_IST = [
  { h: 4, m: 0 },
  { h: 12, m: 0 },
  { h: 20, m: 30 },
];
const IST_OFFSET_MIN = 330;
/** Longest gap between scheduled runs is 8.5 h; past this something went wrong. */
export const STALE_AFTER_MS = 10 * 3600_000;

/** Next scheduled update after `now` (the run itself takes ~1 minute to land). */
export function nextUpdate(now: Date): Date {
  const istMin = (now.getUTCHours() * 60 + now.getUTCMinutes() + IST_OFFSET_MIN) % 1440;
  const dayStartUtc = now.getTime() - (istMin * 60_000 + now.getUTCSeconds() * 1000 + now.getUTCMilliseconds());
  for (const s of SCHEDULE_IST) {
    const at = s.h * 60 + s.m;
    if (at > istMin) return new Date(dayStartUtc + at * 60_000);
  }
  const first = SCHEDULE_IST[0];
  return new Date(dayStartUtc + (1440 + first.h * 60 + first.m) * 60_000);
}

export function isStale(lastRun: string | Date, now: Date): boolean {
  return now.getTime() - new Date(lastRun).getTime() > STALE_AFTER_MS;
}
