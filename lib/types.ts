/** Timer phases. `idle` = no session running. */
export type Phase = 'idle' | 'focus' | 'shortBreak' | 'longBreak';

/** A running (or paused) session, persisted to chrome.storage.session. */
export interface TimerState {
  sessionId: string;
  phase: Phase;
  /** epoch ms when the current phase started */
  startedAt: number;
  /** epoch ms when the current phase ends */
  endsAt: number;
  /** completed focus pomodoros in the current cycle (0..longBreakEvery-1) */
  pomodoroCount: number;
  /** true while paused; endsAt is frozen relative to pausedAt */
  paused: boolean;
  /** epoch ms of pause, when paused */
  pausedAt?: number;
}

export interface Settings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  /** a long break replaces the short break after this many focus pomodoros */
  longBreakEvery: number;
  /** automatically start the next phase when one ends */
  autoStartNext: boolean;
  /** domains the user blocks during a focus session (bare hostnames, no scheme) */
  blocklist: string[];
  /** future-proofing for Phase 2 billing; unused in Phase 1 */
  plan: 'free';
}

/**
 * One completed focus phase. Shaped for a future backend sync (Phase 2):
 * a lift-and-shift of `{ id, completedAt, durationMin }` becomes the sync payload.
 */
export interface SessionRecord {
  id: string;
  /** epoch ms when the focus phase completed */
  completedAt: number;
  durationMin: number;
  /** always 'focus' in Phase 1 (breaks are not recorded) */
  phase: 'focus';
  /** whether this session counts toward stats/streak (always true in Phase 1) */
  counted: boolean;
}

export interface StreakState {
  /** current consecutive-day streak length */
  current: number;
  /** longest streak ever reached */
  best: number;
  /** local day key (YYYY-MM-DD) of the most recent counted session */
  lastDay: string | null;
  /** local month key (YYYY-MM) the freeze budget applies to */
  freezeMonth: string | null;
  /** freezes already spent this month */
  freezesUsed: number;
}

/** One day's completed-pomodoro count, for the weekly chart. */
export interface DayStats {
  /** local day key YYYY-MM-DD */
  day: string;
  count: number;
}
