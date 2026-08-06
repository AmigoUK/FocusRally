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
  /** planned phase length in ms, frozen at creation so later settings edits can't skew the presence bar */
  plannedMs?: number;
  /** ms of confirmed active presence folded in so far (opt-in presence tracking) */
  presenceMs?: number;
  /** epoch ms when the current credited-active stretch began; unset while idle/paused */
  presenceFrom?: number;
  /** true when the pause was automatic (screen locked), so becoming active may resume it */
  autoPaused?: boolean;
}

/**
 * One blocklist entry: a bare hostname plus optional path-level rules, so the
 * blocker can cut distraction surfaces out of a site instead of axing all of it.
 */
export interface BlockEntry {
  /** bare hostname, no scheme (e.g. 'youtube.com') */
  domain: string;
  /**
   * When set, only these path prefixes are blocked (e.g. ['/shorts']) and the
   * rest of the domain stays reachable. Absent = the whole domain is blocked.
   */
  blockPaths?: string[];
  /**
   * Path prefixes that stay reachable during focus (e.g. ['/watch']) — emitted
   * as higher-priority allow rules punching holes in the block.
   */
  allowPaths?: string[];
}

export interface Settings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  /** a long break replaces the short break after this many focus pomodoros */
  longBreakEvery: number;
  /** automatically start the next phase when one ends */
  autoStartNext: boolean;
  /**
   * Base seconds the "break & go anyway" hatch makes you wait, escalating with
   * each same-day escape. 0 (the default) keeps the hatch instant — the delay is
   * a self-chosen commitment device, never imposed.
   */
  escapeDelaySeconds: number;
  /**
   * Opt-in "honest sessions": pause on screen lock and record a pomodoro as
   * counted only when active presence met a generous threshold. Off by default —
   * idleness is not proof of absence (reading, thinking).
   */
  presenceOptIn: boolean;
  /** sites blocked during a focus session, with optional path-level surgery */
  blocklist: BlockEntry[];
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
  /** whether this session counts toward stats/streak (false when the opt-in presence bar wasn't met) */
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

/** Why the user reached for a distraction, named with one tap on the nudge screen. */
export type ParkReason = 'bored' | 'stuck' | 'anxious' | 'habit' | 'info';

/** A temptation parked on the nudge screen instead of breaking the session. */
export interface ParkedTemptation {
  id: string;
  reason: ParkReason;
  /** the blocked URL, when the nudge page knew it */
  targetUrl?: string;
  /** epoch ms when parked */
  parkedAt: number;
}

/** Same-day tally of "break session & go anyway" escapes; resets when the day changes. */
export interface EscapeCounter {
  /** local day key YYYY-MM-DD, '' before the first escape */
  day: string;
  count: number;
}
