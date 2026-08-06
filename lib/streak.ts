import type { StreakState } from './types';
import { addDays, diffDays } from './dates';

export const FREEZES_PER_MONTH = 2;

export function defaultStreak(): StreakState {
  return { current: 0, best: 0, lastDay: null, freezeMonth: null, freezesUsed: 0 };
}

function monthOf(dayKey: string): string {
  return dayKey.slice(0, 7);
}

/** Freezes still available for the month `dayKey` falls in. */
export function freezesRemaining(streak: StreakState, dayKey: string): number {
  if (streak.freezeMonth !== monthOf(dayKey)) return FREEZES_PER_MONTH;
  return Math.max(0, FREEZES_PER_MONTH - streak.freezesUsed);
}

/**
 * Fold a completed-session day into the streak. Idempotent per day (a second
 * session the same day doesn't change the streak). A single missed day can be
 * bridged by spending freezes (one per missed day) from the monthly budget.
 */
export function recordCompletion(streak: StreakState, dayKey: string): StreakState {
  // Reset the monthly freeze budget when the month rolls over.
  const month = monthOf(dayKey);
  let freezesUsed = streak.freezeMonth === month ? streak.freezesUsed : 0;

  if (streak.lastDay === dayKey) return streak; // already counted today

  let current: number;
  if (streak.lastDay == null) {
    current = 1;
  } else {
    const gap = diffDays(dayKey, streak.lastDay);
    if (gap <= 0) {
      // Clock moved backwards / out-of-order record — keep streak, don't double count.
      return { ...streak, freezeMonth: month, freezesUsed };
    }
    if (gap === 1) {
      current = streak.current + 1;
    } else {
      const missed = gap - 1;
      // Bridging draws on the budget of the month the gap STARTED in, so a
      // month rollover can't retroactively revive an already-broken streak.
      const bridgeMonth = monthOf(addDays(streak.lastDay, 1));
      const available =
        streak.freezeMonth === bridgeMonth
          ? FREEZES_PER_MONTH - streak.freezesUsed
          : FREEZES_PER_MONTH;
      if (missed <= available) {
        freezesUsed += missed; // bridge the gap
        current = streak.current + 1;
      } else {
        current = 1; // streak broke
      }
    }
  }

  return {
    current,
    best: Math.max(streak.best, current),
    lastDay: dayKey,
    freezeMonth: month,
    freezesUsed,
  };
}

/**
 * Streak length as it should be *displayed* today, without recording anything.
 * Returns 0 once the streak has lapsed (missed day(s) with no freeze cover).
 */
export function effectiveCurrent(streak: StreakState, todayKey: string): number {
  if (streak.lastDay == null) return 0;
  const gap = diffDays(todayKey, streak.lastDay);
  if (gap <= 1) return streak.current; // today or yesterday → still alive
  const missed = gap - 1;
  // Judge against the budget of the month the gap started in (see recordCompletion).
  return missed <= freezesRemaining(streak, addDays(streak.lastDay, 1))
    ? streak.current
    : 0;
}

/**
 * True when a previously built streak has lapsed (missed days beyond the freeze
 * budget) — the moment to offer a fresh start instead of a cold zero.
 */
export function hasLapsed(streak: StreakState, todayKey: string): boolean {
  return (
    streak.lastDay != null && streak.current > 0 && effectiveCurrent(streak, todayKey) === 0
  );
}
