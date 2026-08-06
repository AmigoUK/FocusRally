import { describe, expect, it } from 'vitest';
import {
  createTimerState,
  formatMMSS,
  isExpired,
  meetsPresence,
  nextPhaseState,
  pause,
  phaseMinutes,
  presenceMsAt,
  presenceStart,
  presenceStop,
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

describe('presence', () => {
  const strict: Settings = { ...settings, presenceOptIn: true };

  it('credits a fresh phase from its start and folds stretches on stop/start', () => {
    let s = createTimerState('focus', 0, 0, settings, 'id');
    s = presenceStop(s, 10 * MIN); // active 0-10
    expect(presenceMsAt(s, 10 * MIN)).toBe(10 * MIN);
    s = presenceStart(s, 15 * MIN); // idle 10-15, active again from 15
    expect(presenceMsAt(s, 20 * MIN)).toBe(15 * MIN);
  });

  it('clamps an open stretch to endsAt and ignores double start/stop', () => {
    let s = createTimerState('focus', 0, 0, settings, 'id');
    expect(presenceStart(s, 5 * MIN)).toBe(s); // already crediting
    expect(presenceMsAt(s, 99 * MIN)).toBe(25 * MIN); // clamped to the phase end
    s = presenceStop(s, 25 * MIN);
    expect(presenceStop(s, 30 * MIN)).toBe(s); // already stopped
  });

  it('earns no presence while paused', () => {
    let s = createTimerState('focus', 0, 0, settings, 'id');
    s = pause(s, 5 * MIN); // 5 min credited, then frozen
    expect(presenceMsAt(s, 20 * MIN)).toBe(5 * MIN);
    s = resume(s, 10 * MIN); // crediting resumes
    expect(presenceMsAt(s, 15 * MIN)).toBe(10 * MIN);
  });

  it('meetsPresence is always true without the opt-in', () => {
    let s = createTimerState('focus', 0, 0, settings, 'id');
    s = presenceStop(s, 1 * MIN); // barely present
    expect(meetsPresence(s, settings, s.endsAt)).toBe(true);
  });

  it('judges against the phase length it was created with, not current settings', () => {
    let s = createTimerState('focus', 0, 0, strict, 'id'); // planned for 25 min
    s = presenceStop(s, 15 * MIN); // 15/25 ≥ 50%
    const longerNow: Settings = { ...strict, focusMinutes: 50 };
    expect(meetsPresence(s, longerNow, s.endsAt)).toBe(true); // 15/50 would fail
  });

  it('meetsPresence enforces the generous threshold when opted in', () => {
    const full = createTimerState('focus', 0, 0, strict, 'id');
    expect(meetsPresence(full, strict, full.endsAt)).toBe(true); // present throughout

    let low = createTimerState('focus', 0, 0, strict, 'id');
    low = presenceStop(low, 10 * MIN); // 10/25 < 50%
    expect(meetsPresence(low, strict, low.endsAt)).toBe(false);

    let ok = presenceStart(low, 15 * MIN); // + 15-25 → 20/25
    expect(meetsPresence(ok, strict, ok.endsAt)).toBe(true);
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
