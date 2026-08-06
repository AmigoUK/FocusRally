import type { ParkReason, TimerState } from './types';

/** popup / options / nudge → background */
export type BackgroundMessage =
  | { type: 'session:start' }
  | { type: 'session:pause' }
  | { type: 'session:resume' }
  | { type: 'session:stop' }
  | { type: 'session:skip' }
  | { type: 'timer:query' }
  /** From the nudge page's "break & go anyway": abort so this session isn't counted. */
  | { type: 'nudge:break' }
  /** Park the temptation for the break instead of breaking the session. */
  | { type: 'nudge:park'; reason: ParkReason; targetUrl?: string };

/** Every background reply is the current timer snapshot, so callers can re-render. */
export interface TimerSnapshot {
  state: TimerState | null;
}

export function sendToBackground(message: BackgroundMessage): Promise<TimerSnapshot> {
  return chrome.runtime.sendMessage(message);
}
