import { describe, expect, it } from 'vitest';
import {
  createTimerState,
  formatMMSS,
  isExpired,
  nextPhaseState,
  pause,
  phaseMinutes,
  remainingMinutes,
  remainingSeconds,
  resume,
} from '../lib/timer';
import { defaultSettings } from '../lib/storage';
import type { Settings } from '../lib/types';

const MIN = 60_000;
const settings: Settings = defaultSettings();

describe('phaseMinutes', () => {
  it('maps each phase to its configured length', () => {
    expect(phaseMinutes('focus', settings)).toBe(25);
    expect(phaseMinutes('shortBreak', settings)).toBe(5);
    expect(phaseMinutes('longBreak', settings)).toBe(15);
    expect(phaseMinutes('idle', settings)).toBe(0);
  });
});

describe('createTimerState', () => {
  it('sets endsAt from the phase length', () => {
    const s = createTimerState('focus', 0, 1_000, settings, 'id');
    expect(s.startedAt).toBe(1_000);
    expect(s.endsAt).toBe(1_000 + 25 * MIN);
    expect(s.paused).toBe(false);
  });
});

describe('nextPhaseState', () => {
  it('goes focus → short break, incrementing the pomodoro count', () => {
    const focus = createTimerState('focus', 0, 0, settings, 'id');
    const next = nextPhaseState(focus, settings, 0, 'id');
    expect(next.phase).toBe('shortBreak');
    expect(next.pomodoroCount).toBe(1);
  });

  it('gives a long break on every 4th completed pomodoro', () => {
    const focus = createTimerState('focus', 3, 0, settings, 'id');
    const next = nextPhaseState(focus, settings, 0, 'id');
    expect(next.phase).toBe('longBreak');
    expect(next.pomodoroCount).toBe(4);
  });

  it('goes break → focus, keeping the count', () => {
    const brk = createTimerState('shortBreak', 2, 0, settings, 'id');
    const next = nextPhaseState(brk, settings, 0, 'id');
    expect(next.phase).toBe('focus');
    expect(next.pomodoroCount).toBe(2);
  });
});

describe('remaining + expiry', () => {
  it('counts down and rounds up', () => {
    const s = createTimerState('focus', 0, 0, settings, 'id');
    expect(remainingSeconds(s, 0)).toBe(25 * 60);
    expect(remainingSeconds(s, 500)).toBe(25 * 60); // rounds up within the first second
    expect(remainingMinutes(s, 24 * MIN)).toBe(1);
    expect(remainingSeconds(s, 25 * MIN)).toBe(0);
  });

  it('is expired only after endsAt and not while paused', () => {
    const s = createTimerState('focus', 0, 0, settings, 'id');
    expect(isExpired(s, 25 * MIN - 1)).toBe(false);
    expect(isExpired(s, 25 * MIN)).toBe(true);
    expect(isExpired(pause(s, 10 * MIN), 25 * MIN)).toBe(false);
  });
});

describe('pause / resume', () => {
  it('freezes the countdown while paused and shifts endsAt on resume', () => {
    const s = createTimerState('focus', 0, 0, settings, 'id');
    const paused = pause(s, 10 * MIN); // 15 min left, frozen
    expect(remainingSeconds(paused, 12 * MIN)).toBe(15 * 60);
    const resumed = resume(paused, 12 * MIN); // paused for 2 min → endsAt shifts +2
    expect(resumed.endsAt).toBe(s.endsAt + 2 * MIN);
    expect(remainingSeconds(resumed, 12 * MIN)).toBe(15 * 60);
  });

  it('pause is idempotent and resume on a running timer is a no-op', () => {
    const s = createTimerState('focus', 0, 0, settings, 'id');
    expect(resume(s, 5 * MIN)).toBe(s);
    const p = pause(s, 5 * MIN);
    expect(pause(p, 6 * MIN)).toBe(p);
  });
});

describe('formatMMSS', () => {
  it('zero-pads minutes and seconds', () => {
    expect(formatMMSS(0)).toBe('00:00');
    expect(formatMMSS(65)).toBe('01:05');
    expect(formatMMSS(25 * 60)).toBe('25:00');
    expect(formatMMSS(-5)).toBe('00:00');
  });
});
