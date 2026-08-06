import type {
  EscapeCounter,
  ParkedTemptation,
  Settings,
  SessionRecord,
  StreakState,
  TimerState,
} from './types';
import { DEFAULT_BLOCKLIST, migrateBlocklist } from './blocklist';
import { defaultEscapes } from './parking';
import { defaultStreak } from './streak';

const SETTINGS_KEY = 'settings';
const HISTORY_KEY = 'history';
const STREAK_KEY = 'streak';
const TIMER_KEY = 'timer';
const PARKED_KEY = 'parked';
const ESCAPES_KEY = 'escapes';

/** Keep history bounded — enough for the weekly chart with generous headroom. */
const HISTORY_LIMIT = 1000;

export function defaultSettings(): Settings {
  return {
    focusMinutes: 25,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
    longBreakEvery: 4,
    autoStartNext: false,
    escapeDelaySeconds: 0,
    presenceOptIn: false,
    blocklist: DEFAULT_BLOCKLIST.map((domain) => ({ domain })),
    plan: 'free',
  };
}

export async function loadSettings(): Promise<Settings> {
  const stored = await chrome.storage.sync.get(SETTINGS_KEY);
  const raw = stored[SETTINGS_KEY] as (Partial<Settings> & { blockEntries?: unknown }) | undefined;
  if (!raw) return defaultSettings();
  const { blockEntries, ...settings } = raw;
  // Deep-merge over defaults so fields added in later versions are forward-compatible.
  const merged = { ...defaultSettings(), ...settings };
  // Prefer the structured entries; fall back to the legacy string[] shape.
  merged.blocklist = migrateBlocklist(blockEntries ?? merged.blocklist);
  return merged;
}

export async function saveSettings(settings: Settings): Promise<void> {
  // chrome.storage.sync is shared with other devices that may run an older
  // version expecting a string[] blocklist — keep that shape under the legacy
  // key and store the structured entries alongside it.
  const payload = {
    ...settings,
    blocklist: settings.blocklist.map((e) => e.domain),
    blockEntries: settings.blocklist,
  };
  await chrome.storage.sync.set({ [SETTINGS_KEY]: payload });
}

export async function loadHistory(): Promise<SessionRecord[]> {
  const stored = await chrome.storage.local.get(HISTORY_KEY);
  return (stored[HISTORY_KEY] as SessionRecord[] | undefined) ?? [];
}

export async function addSessionRecord(record: SessionRecord): Promise<void> {
  const history = await loadHistory();
  history.unshift(record);
  await chrome.storage.local.set({ [HISTORY_KEY]: history.slice(0, HISTORY_LIMIT) });
}

export async function loadStreak(): Promise<StreakState> {
  const stored = await chrome.storage.local.get(STREAK_KEY);
  return (stored[STREAK_KEY] as StreakState | undefined) ?? defaultStreak();
}

export async function saveStreak(streak: StreakState): Promise<void> {
  await chrome.storage.local.set({ [STREAK_KEY]: streak });
}

/** Live timer state lives in session storage: survives SW suspension, clears on browser close. */
export async function loadTimer(): Promise<TimerState | null> {
  const stored = await chrome.storage.session.get(TIMER_KEY);
  return (stored[TIMER_KEY] as TimerState | undefined) ?? null;
}

export async function saveTimer(state: TimerState | null): Promise<void> {
  if (state == null) {
    await chrome.storage.session.remove(TIMER_KEY);
  } else {
    await chrome.storage.session.set({ [TIMER_KEY]: state });
  }
}

export async function loadParked(): Promise<ParkedTemptation[]> {
  const stored = await chrome.storage.local.get(PARKED_KEY);
  return (stored[PARKED_KEY] as ParkedTemptation[] | undefined) ?? [];
}

export async function saveParked(list: ParkedTemptation[]): Promise<void> {
  await chrome.storage.local.set({ [PARKED_KEY]: list });
}

export async function loadEscapes(): Promise<EscapeCounter> {
  const stored = await chrome.storage.local.get(ESCAPES_KEY);
  return (stored[ESCAPES_KEY] as EscapeCounter | undefined) ?? defaultEscapes();
}

export async function saveEscapes(counter: EscapeCounter): Promise<void> {
  await chrome.storage.local.set({ [ESCAPES_KEY]: counter });
}

export function newId(): string {
  return crypto.randomUUID();
}
