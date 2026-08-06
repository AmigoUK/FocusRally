import type { EscapeCounter, ParkedTemptation, ParkReason } from './types';

/** Parked temptations expire after a day — by then the urge is long gone. */
export const PARKED_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** Keep the break "playlist" short so it motivates rather than overwhelms. */
export const PARKED_LIMIT = 20;

export const PARK_REASONS: ParkReason[] = ['bored', 'stuck', 'anxious', 'habit', 'info'];

/**
 * Park a temptation instead of breaking the session. Newest first; re-parking the
 * same URL refreshes it rather than duplicating; the list is capped at PARKED_LIMIT.
 */
export function parkTemptation(
  list: ParkedTemptation[],
  entry: ParkedTemptation,
): ParkedTemptation[] {
  const rest = entry.targetUrl
    ? list.filter((p) => p.targetUrl !== entry.targetUrl)
    : list;
  return [entry, ...rest].slice(0, PARKED_LIMIT);
}

/** Drop entries older than PARKED_MAX_AGE_MS. */
export function expireOld(list: ParkedTemptation[], now: number): ParkedTemptation[] {
  return list.filter((p) => now - p.parkedAt < PARKED_MAX_AGE_MS);
}

/** Remove one parked temptation (visited or dismissed from the break playlist). */
export function unpark(list: ParkedTemptation[], id: string): ParkedTemptation[] {
  return list.filter((p) => p.id !== id);
}

/** Whole minutes since the temptation was parked (never negative). */
export function minutesParked(entry: ParkedTemptation, now: number): number {
  return Math.max(0, Math.floor((now - entry.parkedAt) / 60_000));
}

export function defaultEscapes(): EscapeCounter {
  return { day: '', count: 0 };
}

/** Tally one "break & go anyway"; the counter resets when the day rolls over. */
export function recordEscape(counter: EscapeCounter, dayKey: string): EscapeCounter {
  return counter.day === dayKey
    ? { day: dayKey, count: counter.count + 1 }
    : { day: dayKey, count: 1 };
}

/** Escapes already spent today (0 when the counter is from another day). */
export function escapesToday(counter: EscapeCounter, dayKey: string): number {
  return counter.day === dayKey ? counter.count : 0;
}

/** Escape-hatch delay in seconds: base × (escapes today + 1), gently capped at 5× base. */
export function escapeDelayFor(baseSeconds: number, escapesSoFar: number): number {
  if (baseSeconds <= 0) return 0;
  return Math.min(baseSeconds * (escapesSoFar + 1), baseSeconds * 5);
}
