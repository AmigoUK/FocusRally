/**
 * Local calendar-date helpers. Day keys are `YYYY-MM-DD` in the user's local time
 * (a session at 11pm counts for that day, matching how people think about "today").
 * Arithmetic treats keys as tz-agnostic calendar dates via Date.UTC to avoid DST drift.
 */

export function localDayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function localMonthKey(d: Date): string {
  return localDayKey(d).slice(0, 7);
}

export function dayKeyFromEpoch(epochMs: number): string {
  return localDayKey(new Date(epochMs));
}

function parseDayKeyUtc(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/** Whole calendar days from `from` to `to` (positive when `to` is later). */
export function diffDays(to: string, from: string): number {
  return Math.round((parseDayKeyUtc(to) - parseDayKeyUtc(from)) / 86_400_000);
}

/** Day key `n` days after `key` (n may be negative). */
export function addDays(key: string, n: number): string {
  const d = new Date(parseDayKeyUtc(key) + n * 86_400_000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
