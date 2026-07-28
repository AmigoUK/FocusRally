import { describe, expect, it } from 'vitest';
import { addDays, diffDays, localDayKey, localMonthKey } from '../lib/dates';

describe('localDayKey / localMonthKey', () => {
  it('formats local calendar parts', () => {
    const d = new Date(2026, 6, 28, 23, 30); // 28 Jul 2026, local
    expect(localDayKey(d)).toBe('2026-07-28');
    expect(localMonthKey(d)).toBe('2026-07');
  });
});

describe('diffDays', () => {
  it('counts whole calendar days', () => {
    expect(diffDays('2026-07-28', '2026-07-28')).toBe(0);
    expect(diffDays('2026-07-28', '2026-07-27')).toBe(1);
    expect(diffDays('2026-08-01', '2026-07-30')).toBe(2);
    expect(diffDays('2026-07-27', '2026-07-28')).toBe(-1);
  });

  it('crosses months and years', () => {
    expect(diffDays('2027-01-01', '2026-12-31')).toBe(1);
  });
});

describe('addDays', () => {
  it('moves forward and backward, crossing month boundaries', () => {
    expect(addDays('2026-07-28', 1)).toBe('2026-07-29');
    expect(addDays('2026-07-31', 1)).toBe('2026-08-01');
    expect(addDays('2026-08-01', -1)).toBe('2026-07-31');
    expect(addDays('2026-07-28', -6)).toBe('2026-07-22');
  });
});
