import { defineBackground } from 'wxt/utils/define-background';
import type { BackgroundMessage, TimerSnapshot } from '@/lib/messages';
import type { TimerState } from '@/lib/types';
import {
  createTimerState,
  isExpired,
  meetsPresence,
  nextPhaseState,
  pause,
  phaseMinutes,
  presenceStart,
  presenceStop,
  remainingMinutes,
  resume,
} from '@/lib/timer';
import {
  addSessionRecord,
  loadEscapes,
  loadParked,
  loadSettings,
  loadStreak,
  loadTimer,
  newId,
  saveEscapes,
  saveParked,
  saveStreak,
  saveTimer,
} from '@/lib/storage';
import { buildBlockingRules, toMatchPattern } from '@/lib/blocklist';
import { expireOld, parkTemptation, recordEscape } from '@/lib/parking';
import { recordCompletion } from '@/lib/streak';
import { dayKeyFromEpoch } from '@/lib/dates';

const PHASE_END_ALARM = 'phase-end';
const BADGE_TICK_ALARM = 'badge-tick';

const BADGE_COLORS: Record<string, string> = {
  focus: '#f97316',
  shortBreak: '#22c55e',
  longBreak: '#22c55e',
};

export default defineBackground(() => {
  // Open onboarding on first install.
  chrome.runtime.onInstalled.addListener((details) => {
    if (details.reason === 'install') {
      void chrome.tabs.create({ url: chrome.runtime.getURL('/onboarding.html') });
    }
  });

  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === PHASE_END_ALARM) void onPhaseEnd();
    else if (alarm.name === BADGE_TICK_ALARM) void refreshBadge();
  });

  // Opt-in presence tracking; the listener itself checks the setting per event.
  chrome.idle.setDetectionInterval(60);
  chrome.idle.onStateChanged.addListener((idleState) => void onIdleState(idleState));

  // Settings edits (e.g. toggling a path preset mid-session) re-project the blocker.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && changes['settings']) void loadTimer().then(reconcile);
  });

  chrome.runtime.onMessage.addListener((message: BackgroundMessage, _sender, sendResponse) => {
    handleMessage(message)
      .then((state) => sendResponse({ state } satisfies TimerSnapshot))
      .catch((error) => {
        console.error('[FocusRally] message failed', error);
        sendResponse({ state: null } satisfies TimerSnapshot);
      });
    return true; // async response
  });

  // On every service-worker start, catch up on any phase that ended while asleep.
  void catchUp();
});

async function handleMessage(message: BackgroundMessage): Promise<TimerState | null> {
  switch (message.type) {
    case 'session:start':
      return startFocus();
    case 'session:pause':
      return mutate((s) => (s ? pause(s, Date.now()) : s));
    case 'session:resume':
      return mutate((s) => (s ? resume(s, Date.now()) : s));
    case 'session:stop':
      return stopSession();
    case 'nudge:break':
      return escapeAndStop();
    case 'nudge:park':
      return parkFromNudge(message.reason, message.targetUrl);
    case 'session:skip':
      return skipPhase();
    case 'timer:query':
      return loadTimer();
  }
}

/**
 * "Break & go anyway": tally the escape, then stop so the session doesn't count.
 * The nudge page's state can be stale (left open past the phase end), so only a
 * live, unexpired focus phase counts as an escape — anything else is a no-op.
 */
async function escapeAndStop(): Promise<TimerState | null> {
  const state = await loadTimer();
  if (!state || state.phase !== 'focus' || isExpired(state, Date.now())) return state;
  const escapes = await loadEscapes();
  await saveEscapes(recordEscape(escapes, dayKeyFromEpoch(Date.now())));
  return stopSession();
}

/**
 * Presence, when opted in: a lock auto-pauses the focus phase (activity resumes
 * it); plain idleness only stops presence credit — it is not proof of absence.
 */
async function onIdleState(idleState: 'active' | 'idle' | 'locked'): Promise<void> {
  const settings = await loadSettings();
  if (!settings.presenceOptIn) return;
  const now = Date.now();
  await mutate((s) => {
    if (!s || s.phase !== 'focus') return s;
    if (idleState === 'locked') {
      return s.paused ? s : { ...pause(s, now), autoPaused: true };
    }
    if (idleState === 'idle') {
      return s.paused ? s : presenceStop(s, now);
    }
    // active again
    if (s.paused) return s.autoPaused ? resume(s, now) : s;
    return presenceStart(s, now);
  });
}

/** Park the temptation for the break; the session keeps running untouched. */
async function parkFromNudge(
  reason: Extract<BackgroundMessage, { type: 'nudge:park' }>['reason'],
  targetUrl?: string,
): Promise<TimerState | null> {
  const now = Date.now();
  const list = expireOld(await loadParked(), now);
  await saveParked(parkTemptation(list, { id: newId(), reason, targetUrl, parkedAt: now }));
  return loadTimer();
}

/** Apply a pure transform to the stored timer, then reconcile side effects. */
async function mutate(fn: (s: TimerState | null) => TimerState | null): Promise<TimerState | null> {
  const current = await loadTimer();
  const next = fn(current);
  await saveTimer(next);
  await reconcile(next);
  return next;
}

async function startFocus(): Promise<TimerState | null> {
  const settings = await loadSettings();
  const existing = await loadTimer();
  const now = Date.now();
  // Continue the pomodoro cycle if a session is already in progress; else start fresh.
  const count = existing && existing.phase !== 'idle' ? existing.pomodoroCount : 0;
  const state = createTimerState('focus', count, now, settings, existing?.sessionId ?? newId());
  await saveTimer(state);
  await reconcile(state);
  return state;
}

async function stopSession(): Promise<null> {
  await saveTimer(null);
  await reconcile(null);
  return null;
}

/** Jump to the next phase without recording the current one (it doesn't count). */
async function skipPhase(): Promise<TimerState | null> {
  const settings = await loadSettings();
  const state = await loadTimer();
  if (!state) return null;
  const now = Date.now();
  let next = nextPhaseState(state, settings, now, state.sessionId);
  if (!settings.autoStartNext) next = pause(next, now); // present the next phase as ready
  await saveTimer(next);
  await reconcile(next);
  return next;
}

async function onPhaseEnd(): Promise<void> {
  const state = await loadTimer();
  if (!state) return;
  if (!isExpired(state, Date.now())) {
    await reconcile(state); // fired early or state moved on — re-arm
    return;
  }
  await completePhase(state);
}

/** Record a completed focus phase and advance. Called by the alarm and by catchUp(). */
async function completePhase(state: TimerState): Promise<void> {
  const settings = await loadSettings();
  const now = Date.now();

  if (state.phase === 'focus') {
    const counted = meetsPresence(state, settings, state.endsAt);
    await addSessionRecord({
      id: newId(),
      completedAt: state.endsAt,
      durationMin: phaseMinutes('focus', settings),
      phase: 'focus',
      counted,
    });
    if (counted) {
      const streak = await loadStreak();
      await saveStreak(recordCompletion(streak, dayKeyFromEpoch(state.endsAt)));
    }
  }

  let next = nextPhaseState(state, settings, now, state.sessionId);
  if (!settings.autoStartNext) next = pause(next, now);
  await saveTimer(next);
  await reconcile(next);
  // An auto-started phase begins presence-credited, but nobody may be there —
  // and with the system state unchanged, no idle event will ever fire to say so.
  await syncPresence();
}

/**
 * Reconcile presence with the *current* idle state for a running focus phase.
 * Needed after auto-started transitions and SW restarts, where
 * chrome.idle.onStateChanged stays silent because nothing changed.
 */
async function syncPresence(): Promise<void> {
  const settings = await loadSettings();
  if (!settings.presenceOptIn) return;
  const state = await loadTimer();
  if (!state || state.phase !== 'focus' || state.paused) return;
  const idleNow = await chrome.idle.queryState(60);
  if (idleNow !== 'active') await onIdleState(idleNow);
}

/** Process any phases that elapsed while the service worker was suspended. */
async function catchUp(): Promise<void> {
  let state = await loadTimer();
  if (!state) {
    await updateBadge(null);
    return;
  }
  let guard = 0;
  while (state && isExpired(state, Date.now()) && guard++ < 20) {
    await completePhase(state);
    state = await loadTimer();
    if (state?.paused) break; // reached a "ready" phase awaiting the user
  }
  await reconcile(state);
  await syncPresence();
}

/**
 * Bring alarms, the blocker and the badge into line with the current timer state.
 * Blocking is on only while a focus phase is actively running (not paused/ready).
 */
async function reconcile(state: TimerState | null): Promise<void> {
  const running = !!state && !state.paused && state.phase !== 'idle';

  await setBlocking(!!state && state.phase === 'focus' && !state.paused);

  if (running && state) {
    await chrome.alarms.create(PHASE_END_ALARM, { when: state.endsAt });
    await chrome.alarms.create(BADGE_TICK_ALARM, { periodInMinutes: 1 });
  } else {
    await chrome.alarms.clear(PHASE_END_ALARM);
    await chrome.alarms.clear(BADGE_TICK_ALARM);
  }

  await updateBadge(state);
}

async function setBlocking(active: boolean): Promise<void> {
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existing.map((r) => r.id);
  let addRules: chrome.declarativeNetRequest.Rule[] = [];

  if (!active) {
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
    return;
  }

  const settings = await loadSettings();
  const nudgeUrl = chrome.runtime.getURL('/nudge.html');
  const inputs = await Promise.all(
    settings.blocklist.map(async (entry) => ({
      domain: entry.domain,
      canRedirect: await hasHostAccess(entry.domain),
      blockPaths: entry.blockPaths,
      allowPaths: entry.allowPaths,
    })),
  );

  // Prefer the redirect that preserves the original URL; if Chrome rejects a
  // regexSubstitution pointing at a chrome-extension URL, fall back to the documented
  // extensionPath redirect so blocking + the nudge screen still work.
  try {
    addRules = buildBlockingRules(inputs, nudgeUrl, 1, true);
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
  } catch (error) {
    console.warn('[FocusRally] regexSubstitution redirect rejected, using extensionPath', error);
    addRules = buildBlockingRules(inputs, nudgeUrl, 1, false);
    const stillPresent = (await chrome.declarativeNetRequest.getDynamicRules()).map((r) => r.id);
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: stillPresent, addRules });
  }
}

async function hasHostAccess(domain: string): Promise<boolean> {
  try {
    return await chrome.permissions.contains({ origins: [toMatchPattern(domain)] });
  } catch {
    return false;
  }
}

async function refreshBadge(): Promise<void> {
  await updateBadge(await loadTimer());
}

async function updateBadge(state: TimerState | null): Promise<void> {
  if (!state || state.phase === 'idle' || state.paused) {
    await chrome.action.setBadgeText({ text: '' });
    return;
  }
  const mins = remainingMinutes(state, Date.now());
  await chrome.action.setBadgeText({ text: String(mins) });
  await chrome.action.setBadgeBackgroundColor({ color: BADGE_COLORS[state.phase] ?? '#2563eb' });
  await chrome.action.setBadgeTextColor?.({ color: '#ffffff' });
}
