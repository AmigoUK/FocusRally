import { describe, expect, it } from 'vitest';
import {
  defaultStreak,
  effectiveCurrent,
  FREEZES_PER_MONTH,
  freezesRemaining,
  hasLapsed,
  recordCompletion,
} from '../lib/streak';

describe('recordCompletion', () => {
  it('starts a streak at 1', () => {
    const s = recordCompletion(defaultStreak(), '2026-07-10');
    expect(s.current).toBe(1);
    expect(s.best).toBe(1);
    expect(s.lastDay).toBe('2026-07-10');
  });

  it('increments on consecutive days', () => {
    let s = recordCompletion(defaultStreak(), '2026-07-10');
    s = recordCompletion(s, '2026-07-11');
    s = recordCompletion(s, '2026-07-12');
    expect(s.current).toBe(3);
    expect(s.best).toBe(3);
  });

  it('is idempotent for a second session the same day', () => {
    let s = recordCompletion(defaultStreak(), '2026-07-10');
    s = recordCompletion(s, '2026-07-10');
    expect(s.current).toBe(1);
  });

  it('bridges a single missed day by spending one freeze', () => {
    let s = recordCompletion(defaultStreak(), '2026-07-10');
    s = recordCompletion(s, '2026-07-12'); // skipped the 11th
    expect(s.current).toBe(2);
    expect(s.freezesUsed).toBe(1);
    expect(freezesRemaining(s, '2026-07-12')).toBe(FREEZES_PER_MONTH - 1);
  });

  it('resets when the gap exceeds the freeze budget', () => {
    let s = recordCompletion(defaultStreak(), '2026-07-10');
    s = recordCompletion(s, '2026-07-14'); // 3 missed days > 2 freezes
    expect(s.current).toBe(1);
    expect(s.freezesUsed).toBe(0);
  });

  it('keeps best after a reset', () => {
    let s = recordCompletion(defaultStreak(), '2026-07-01');
    s = recordCompletion(s, '2026-07-02');
    s = recordCompletion(s, '2026-07-03'); // best 3
    s = recordCompletion(s, '2026-07-20'); // reset current to 1
    expect(s.current).toBe(1);
    expect(s.best).toBe(3);
  });

  it('refills the freeze budget when the month rolls over', () => {
    let s = recordCompletion(defaultStreak(), '2026-07-30');
    s = recordCompletion(s, '2026-08-01'); // skipped 31st, but new month → fresh freezes
    expect(s.current).toBe(2);
    expect(s.freezesUsed).toBe(1);
    expect(freezesRemaining(s, '2026-08-01')).toBe(FREEZES_PER_MONTH - 1);
  });

  it('ignores out-of-order (earlier) days without breaking the streak', () => {
    let s = recordCompletion(defaultStreak(), '2026-07-10');
    s = recordCompletion(s, '2026-07-11');
    const before = s.current;
    s = recordCompletion(s, '2026-07-05');
    expect(s.current).toBe(before);
  });
});

describe('effectiveCurrent', () => {
  it('shows the streak on the same or next day', () => {
    const s = recordCompletion(defaultStreak(), '2026-07-10');
    expect(effectiveCurrent(s, '2026-07-10')).toBe(1);
    expect(effectiveCurrent(s, '2026-07-11')).toBe(1);
  });

  it('still shows it within freeze range', () => {
    const s = recordCompletion(defaultStreak(), '2026-07-10');
    expect(effectiveCurrent(s, '2026-07-12')).toBe(1); // one missed day, freeze available
  });

  it('drops to 0 once lapsed beyond freezes', () => {
    const s = recordCompletion(defaultStreak(), '2026-07-10');
    expect(effectiveCurrent(s, '2026-07-20')).toBe(0);
  });

  it('is 0 with no history', () => {
    expect(effectiveCurrent(defaultStreak(), '2026-07-10')).toBe(0);
  });
});

describe('hasLapsed', () => {
  it('is false with no history (nothing to restart)', () => {
    expect(hasLapsed(defaultStreak(), '2026-07-10')).toBe(false);
  });

  it('is false while the streak is alive or freeze-covered', () => {
    const s = recordCompletion(defaultStreak(), '2026-07-10');
    expect(hasLapsed(s, '2026-07-11')).toBe(false);
    expect(hasLapsed(s, '2026-07-12')).toBe(false); // bridged by a freeze
  });

  it('is true once the streak lapsed beyond the freeze budget', () => {
    const s = recordCompletion(defaultStreak(), '2026-07-10');
    expect(hasLapsed(s, '2026-07-20')).toBe(true);
  });
});

describe('month rollover on an exhausted budget', () => {
  // Freezes already spent in July; the streak lapsed before the month ended.
  const exhausted = {
    current: 5,
    best: 5,
    lastDay: '2026-07-29',
    freezeMonth: '2026-07',
    freezesUsed: FREEZES_PER_MONTH,
  };

  it('does not resurrect a lapsed streak when the month rolls over', () => {
    expect(effectiveCurrent(exhausted, '2026-07-31')).toBe(0); // lapsed in July
    expect(effectiveCurrent(exhausted, '2026-08-01')).toBe(0); // stays lapsed in August
    expect(hasLapsed(exhausted, '2026-08-01')).toBe(true);
  });

  it("bridging across the boundary draws on the lapsed month's budget", () => {
    const next = recordCompletion(exhausted, '2026-08-01'); // missed Jul 30-31, July budget empty
    expect(next.current).toBe(1); // broke — August freezes don't apply retroactively
    expect(next.best).toBe(5);
  });
});
