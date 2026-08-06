import { describe, expect, it } from 'vitest';
import { cardModel } from '../lib/card';
import { defaultStreak, recordCompletion } from '../lib/streak';
import type { SessionRecord } from '../lib/types';

const DAY = 86_400_000;
const TODAY = '2026-08-06';
const TODAY_NOON = Date.UTC(2026, 7, 6, 12);

function session(daysAgo: number, counted = true): SessionRecord {
  return {
    id: `s-${daysAgo}-${counted}`,
    completedAt: TODAY_NOON - daysAgo * DAY,
    durationMin: 25,
    phase: 'focus',
    counted,
  };
}

describe('cardModel', () => {
  it('aggregates the week, ignoring uncounted sessions', () => {
    const history = [session(0), session(0), session(1), session(2, false), session(10)];
    const m = cardModel(history, defaultStreak(), TODAY);
    expect(m.week).toHaveLength(7);
    expect(m.weekTotal).toBe(3); // 2 today + 1 yesterday; uncounted + old are out
    expect(m.totalAll).toBe(4); // all-time still counts the 10-days-ago one
    expect(m.maxCount).toBe(2);
  });

  it('floors maxCount at 1 for an empty week', () => {
    const m = cardModel([], defaultStreak(), TODAY);
    expect(m.weekTotal).toBe(0);
    expect(m.maxCount).toBe(1);
  });

  it('reports the live streak and milestone tiers', () => {
    let s = defaultStreak();
    for (let i = 6; i >= 0; i--) {
      s = recordCompletion(s, new Date(TODAY_NOON - i * DAY).toISOString().slice(0, 10));
    }
    const m = cardModel([], s, TODAY);
    expect(m.streak).toBe(7);
    expect(m.milestone).toBe(7);

    expect(cardModel([], defaultStreak(), TODAY).milestone).toBeNull();
  });
});
