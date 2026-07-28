import type { DayStats, SessionRecord } from './types';
import { addDays, dayKeyFromEpoch } from './dates';

/** Count completed sessions per local day. */
export function toDayCounts(records: SessionRecord[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const r of records) {
    if (!r.counted) continue;
    const key = dayKeyFromEpoch(r.completedAt);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** The last `days` days ending today (oldest → newest), with per-day counts. */
export function weekStats(records: SessionRecord[], todayKey: string, days = 7): DayStats[] {
  const counts = toDayCounts(records);
  const out: DayStats[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = addDays(todayKey, -i);
    out.push({ day, count: counts.get(day) ?? 0 });
  }
  return out;
}

export function totalToday(records: SessionRecord[], todayKey: string): number {
  return toDayCounts(records).get(todayKey) ?? 0;
}

export function totalAll(records: SessionRecord[]): number {
  return records.filter((r) => r.counted).length;
}
