import { describe, expect, it } from 'vitest';
import { toDayCounts, totalAll, totalToday, weekStats } from '../lib/stats';
import { localDayKey } from '../lib/dates';
import type { SessionRecord } from '../lib/types';

function rec(date: Date, counted = true): SessionRecord {
  return { id: Math.random().toString(), completedAt: date.getTime(), durationMin: 25, phase: 'focus', counted };
}

// Build records at local noon so the day key is unambiguous regardless of timezone.
const noon = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12, 0, 0);

describe('toDayCounts', () => {
  it('counts counted sessions per local day and ignores uncounted', () => {
    const records = [rec(noon(2026, 7, 28)), rec(noon(2026, 7, 28)), rec(noon(2026, 7, 27)), rec(noon(2026, 7, 28), false)];
    const counts = toDayCounts(records);
    expect(counts.get('2026-07-28')).toBe(2);
    expect(counts.get('2026-07-27')).toBe(1);
  });
});

describe('weekStats', () => {
  const today = localDayKey(noon(2026, 7, 28));
  const records = [rec(noon(2026, 7, 28)), rec(noon(2026, 7, 28)), rec(noon(2026, 7, 26))];

  it('returns 7 days oldest → newest ending today', () => {
    const week = weekStats(records, today);
    expect(week).toHaveLength(7);
    expect(week[6].day).toBe('2026-07-28');
    expect(week[0].day).toBe('2026-07-22');
  });

  it('fills counts and zeros', () => {
    const week = weekStats(records, today);
    const byDay = Object.fromEntries(week.map((d) => [d.day, d.count]));
    expect(byDay['2026-07-28']).toBe(2);
    expect(byDay['2026-07-26']).toBe(1);
    expect(byDay['2026-07-27']).toBe(0);
  });
});

describe('totals', () => {
  const today = localDayKey(noon(2026, 7, 28));
  const records = [rec(noon(2026, 7, 28)), rec(noon(2026, 7, 27)), rec(noon(2026, 7, 28), false)];
  it('totalToday counts only today and only counted', () => {
    expect(totalToday(records, today)).toBe(1);
  });
  it('totalAll counts every counted record', () => {
    expect(totalAll(records)).toBe(2);
  });
});
