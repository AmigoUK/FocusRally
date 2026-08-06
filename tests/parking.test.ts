import { describe, expect, it } from 'vitest';
import {
  defaultEscapes,
  escapeDelayFor,
  escapesToday,
  expireOld,
  minutesParked,
  PARKED_LIMIT,
  PARKED_MAX_AGE_MS,
  parkTemptation,
  recordEscape,
  unpark,
} from '../lib/parking';
import type { ParkedTemptation } from '../lib/types';

function entry(over: Partial<ParkedTemptation> = {}): ParkedTemptation {
  return { id: over.id ?? 'id-1', reason: 'bored', parkedAt: 1_000_000, ...over };
}

describe('parkTemptation', () => {
  it('prepends the newest entry', () => {
    const list = parkTemptation([entry({ id: 'old' })], entry({ id: 'new' }));
    expect(list.map((p) => p.id)).toEqual(['new', 'old']);
  });

  it('refreshes instead of duplicating the same URL', () => {
    const url = 'https://example.com/feed';
    const first = entry({ id: 'a', targetUrl: url, parkedAt: 1 });
    const again = entry({ id: 'b', targetUrl: url, parkedAt: 2 });
    const list = parkTemptation([first], again);
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe('b');
  });

  it('keeps entries without a URL distinct', () => {
    const list = parkTemptation([entry({ id: 'a' })], entry({ id: 'b' }));
    expect(list).toHaveLength(2);
  });

  it('caps the list at PARKED_LIMIT', () => {
    let list: ParkedTemptation[] = [];
    for (let i = 0; i < PARKED_LIMIT + 5; i++) {
      list = parkTemptation(list, entry({ id: `id-${i}` }));
    }
    expect(list).toHaveLength(PARKED_LIMIT);
    expect(list[0].id).toBe(`id-${PARKED_LIMIT + 4}`); // newest survived
  });
});

describe('expireOld / unpark / minutesParked', () => {
  it('drops entries older than a day and keeps fresh ones', () => {
    const now = 10_000_000;
    const fresh = entry({ id: 'fresh', parkedAt: now - 1000 });
    const stale = entry({ id: 'stale', parkedAt: now - PARKED_MAX_AGE_MS });
    expect(expireOld([fresh, stale], now).map((p) => p.id)).toEqual(['fresh']);
  });

  it('unparks by id', () => {
    const list = [entry({ id: 'a' }), entry({ id: 'b' })];
    expect(unpark(list, 'a').map((p) => p.id)).toEqual(['b']);
  });

  it('reports whole minutes since parking, never negative', () => {
    const e = entry({ parkedAt: 1_000_000 });
    expect(minutesParked(e, 1_000_000 + 179_000)).toBe(2);
    expect(minutesParked(e, 999_000)).toBe(0);
  });
});

describe('escape counter', () => {
  it('counts escapes within the same day', () => {
    let c = recordEscape(defaultEscapes(), '2026-08-06');
    c = recordEscape(c, '2026-08-06');
    expect(escapesToday(c, '2026-08-06')).toBe(2);
  });

  it('resets when the day rolls over', () => {
    let c = recordEscape(defaultEscapes(), '2026-08-06');
    c = recordEscape(c, '2026-08-07');
    expect(escapesToday(c, '2026-08-07')).toBe(1);
  });

  it('reads 0 for a day the counter is not from', () => {
    const c = recordEscape(defaultEscapes(), '2026-08-06');
    expect(escapesToday(c, '2026-08-07')).toBe(0);
    expect(escapesToday(defaultEscapes(), '2026-08-06')).toBe(0);
  });
});

describe('escapeDelayFor', () => {
  it('is 0 when the feature is off', () => {
    expect(escapeDelayFor(0, 3)).toBe(0);
  });

  it('escalates with each same-day escape', () => {
    expect(escapeDelayFor(5, 0)).toBe(5);
    expect(escapeDelayFor(5, 1)).toBe(10);
    expect(escapeDelayFor(5, 2)).toBe(15);
  });

  it('caps at five times the base', () => {
    expect(escapeDelayFor(5, 10)).toBe(25);
  });
});
