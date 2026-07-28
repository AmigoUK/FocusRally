import type { Phase, Settings, TimerState } from './types';

const MIN_MS = 60_000;

/** Configured length of a phase, in minutes. `idle` has no duration. */
export function phaseMinutes(phase: Phase, settings: Settings): number {
  switch (phase) {
    case 'focus':
      return settings.focusMinutes;
    case 'shortBreak':
      return settings.shortBreakMinutes;
    case 'longBreak':
      return settings.longBreakMinutes;
    case 'idle':
      return 0;
  }
}

/** Build a fresh, running (unpaused) state for `phase` starting at `now`. */
export function createTimerState(
  phase: Phase,
  pomodoroCount: number,
  now: number,
  settings: Settings,
  sessionId: string,
): TimerState {
  return {
    sessionId,
    phase,
    startedAt: now,
    endsAt: now + phaseMinutes(phase, settings) * MIN_MS,
    pomodoroCount,
    paused: false,
  };
}

/**
 * The phase that follows the current one once it ends.
 *  - focus  → shortBreak, or longBreak every `longBreakEvery` completed pomodoros
 *  - break  → focus
 * `pomodoroCount` reflects completed focus pomodoros *after* this transition.
 */
export function nextPhaseState(
  state: TimerState,
  settings: Settings,
  now: number,
  sessionId: string,
): TimerState {
  if (state.phase === 'focus') {
    const pomodoroCount = state.pomodoroCount + 1;
    const isLong = pomodoroCount % settings.longBreakEvery === 0;
    return createTimerState(
      isLong ? 'longBreak' : 'shortBreak',
      pomodoroCount,
      now,
      settings,
      sessionId,
    );
  }
  // shortBreak / longBreak / idle → focus
  return createTimerState('focus', state.pomodoroCount, now, settings, sessionId);
}

/** Milliseconds left in the current phase (0 once elapsed). Honours pause. */
export function remainingMs(state: TimerState, now: number): number {
  const reference = state.paused && state.pausedAt != null ? state.pausedAt : now;
  return Math.max(0, state.endsAt - reference);
}

/** Whole seconds left, rounded up so the display shows 25:00 at the start. */
export function remainingSeconds(state: TimerState, now: number): number {
  return Math.ceil(remainingMs(state, now) / 1000);
}

/** Whole minutes left, rounded up — used for the toolbar badge. */
export function remainingMinutes(state: TimerState, now: number): number {
  return Math.ceil(remainingMs(state, now) / MIN_MS);
}

/** True once the phase has run out (and is not paused). */
export function isExpired(state: TimerState, now: number): boolean {
  return !state.paused && now >= state.endsAt;
}

/** Freeze the countdown. No-op if already paused. */
export function pause(state: TimerState, now: number): TimerState {
  if (state.paused) return state;
  return { ...state, paused: true, pausedAt: now };
}

/** Resume, shifting `endsAt` forward by the time spent paused. */
export function resume(state: TimerState, now: number): TimerState {
  if (!state.paused || state.pausedAt == null) return state;
  const pausedFor = now - state.pausedAt;
  return {
    ...state,
    paused: false,
    pausedAt: undefined,
    endsAt: state.endsAt + pausedFor,
  };
}

/** `MM:SS` for a non-negative second count. */
export function formatMMSS(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}
