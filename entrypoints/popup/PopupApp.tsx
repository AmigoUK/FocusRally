import { useEffect, useMemo, useState } from 'preact/hooks';
import { AppVersion } from '@/components/AppVersion';
import { useT } from '@/lib/i18n';
import { sendToBackground, type BackgroundMessage } from '@/lib/messages';
import type {
  ParkedTemptation,
  SessionRecord,
  Settings,
  StreakState,
  TimerState,
} from '@/lib/types';
import { formatMMSS, remainingSeconds } from '@/lib/timer';
import {
  defaultSettings,
  loadHistory,
  loadParked,
  loadSettings,
  loadStreak,
  saveParked,
} from '@/lib/storage';
import { defaultStreak, effectiveCurrent, freezesRemaining, hasLapsed } from '@/lib/streak';
import { expireOld, minutesParked, unpark } from '@/lib/parking';
import { totalAll, totalToday, weekStats } from '@/lib/stats';
import { dayKeyFromEpoch, localDayKey } from '@/lib/dates';
import { CARD_HEIGHT, CARD_WIDTH, cardModel, renderCard } from '@/lib/card';

/** Bare hostname for display, or '' when the URL is unparsable. */
function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function PopupApp() {
  const { t, lang } = useT();
  const [state, setState] = useState<TimerState | null>(null);
  const [settings, setSettings] = useState<Settings>(defaultSettings());
  const [history, setHistory] = useState<SessionRecord[]>([]);
  const [streak, setStreak] = useState<StreakState>(defaultStreak());
  const [parked, setParked] = useState<ParkedTemptation[]>([]);
  const [now, setNow] = useState(Date.now());

  async function refreshTimer() {
    const { state } = await sendToBackground({ type: 'timer:query' });
    setState(state);
  }

  async function refreshStats() {
    setHistory(await loadHistory());
    setStreak(await loadStreak());
    setParked(expireOld(await loadParked(), Date.now()));
  }

  async function dismissParked(id: string) {
    const next = unpark(parked, id);
    setParked(next);
    await saveParked(next);
  }

  /** Visit a parked temptation from the break playlist, then clear it. */
  async function openParked(p: ParkedTemptation) {
    if (p.targetUrl) void chrome.tabs.create({ url: p.targetUrl });
    await dismissParked(p.id);
  }

  const [cardUrl, setCardUrl] = useState<string | null>(null);

  /** t() with plural category suffix (.one/.few/.many), falling back to the base key. */
  function pluralT(key: string, n: number): string {
    const cat = new Intl.PluralRules(lang).select(n);
    const variant = t(`${key}.${cat}`);
    return variant === `${key}.${cat}` ? t(key) : variant;
  }

  /** Render the shareable week card fully on-device and preview it. */
  function makeCard() {
    const model = cardModel(history, streak, todayKey);
    const fmt = new Intl.DateTimeFormat(lang, { weekday: 'narrow' });
    const strings = {
      appName: t('app.name'),
      title: t('card.title'),
      sessions: pluralT('card.sessions', model.weekTotal),
      streakLabel: pluralT('card.streakLabel', model.streak),
      totalLabel: pluralT('card.totalLabel', model.totalAll),
      milestone: t('card.milestone', { n: model.milestone ?? 0 }),
      dayLabels: model.week.map((d) => fmt.format(new Date(`${d.day}T12:00:00`))),
    };
    const canvas = document.createElement('canvas');
    canvas.width = CARD_WIDTH;
    canvas.height = CARD_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderCard(ctx, model, strings);
    canvas.toBlob((blob) => {
      if (blob) setCardUrl(URL.createObjectURL(blob));
    }, 'image/png');
  }

  function closeCard() {
    if (cardUrl) URL.revokeObjectURL(cardUrl);
    setCardUrl(null);
  }

  async function send(type: BackgroundMessage['type']) {
    const { state } = await sendToBackground({ type } as BackgroundMessage);
    setState(state);
    void refreshStats();
  }

  useEffect(() => {
    void refreshTimer();
    void refreshStats();
    void loadSettings().then(setSettings);
  }, []);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 250);
    const poll = setInterval(() => void refreshTimer(), 1000);
    return () => {
      clearInterval(tick);
      clearInterval(poll);
    };
  }, []);

  const phase = state?.phase ?? 'idle';
  const paused = state?.paused ?? false;
  const isIdle = !state || phase === 'idle';

  const seconds = state
    ? remainingSeconds(state, now)
    : settings.focusMinutes * 60;

  const todayKey = localDayKey(new Date(now));
  const week = useMemo(() => weekStats(history, todayKey), [history, todayKey]);
  const maxCount = Math.max(1, ...week.map((d) => d.count));

  return (
    <div class="popup">
      <div class="popup-header">
        <h1>
          {t('app.name')}
          <AppVersion />
        </h1>
        <span class={`phase-pill ${phase}`}>{t(`phase.${phase}`)}</span>
      </div>

      <div class="timer-display">{formatMMSS(seconds)}</div>
      <div class="timer-sub">
        {isIdle
          ? hasLapsed(streak, todayKey)
            ? t('popup.freshStart')
            : t('popup.idleSub')
          : paused
            ? t('popup.pausedSub')
            : ' '}
      </div>

      <Controls isIdle={isIdle} paused={paused} phase={phase} t={t} send={send} />

      {history[0] &&
        !history[0].counted &&
        dayKeyFromEpoch(history[0].completedAt) === todayKey && (
          <p class="hint" style={{ textAlign: 'center' }}>
            {t('popup.notCounted')}
          </p>
        )}

      {(phase === 'shortBreak' || phase === 'longBreak') && parked.length > 0 && (
        <>
          <h2>{t('popup.parkedTitle')}</h2>
          <ul class="parked-list">
            {parked.map((p) => (
              <li key={p.id} class="parked-item">
                <button class="parked-open" onClick={() => void openParked(p)}>
                  <span class="parked-reason">{t(`nudge.reason.${p.reason}`)}</span>
                  {p.targetUrl && <span class="parked-host">{hostOf(p.targetUrl)}</span>}
                  <span class="parked-ago">
                    {t('popup.parkedAgo', { m: minutesParked(p, now) })}
                  </span>
                </button>
                <button class="parked-dismiss" onClick={() => void dismissParked(p.id)}>
                  ×
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2>{t('stats.week')}</h2>
      <div class="week-chart">
        {week.map((d) => {
          const isToday = d.day === todayKey;
          const heightPct = d.count === 0 ? 0 : Math.round((d.count / maxCount) * 100);
          const label = new Intl.DateTimeFormat(lang, { weekday: 'narrow' }).format(
            new Date(`${d.day}T12:00:00`),
          );
          return (
            <div class="week-col" key={d.day} title={`${d.day}: ${d.count}`}>
              <div
                class={`week-bar ${d.count === 0 ? 'empty' : ''} ${isToday ? 'today' : ''}`}
                style={{ height: d.count === 0 ? '3px' : `${Math.max(6, heightPct)}%` }}
              />
              <span class="week-label">{label}</span>
            </div>
          );
        })}
      </div>

      <div class="stat-row">
        <div class="stat">
          <div class="stat-value">{totalToday(history, todayKey)}</div>
          <div class="stat-label">{t('stats.today')}</div>
        </div>
        <div class="stat">
          <div class="stat-value">{effectiveCurrent(streak, todayKey)}</div>
          <div class="stat-label">{t('stats.streak')}</div>
        </div>
        <div class="stat" title={t('stats.freezesHint')}>
          <div class="stat-value">❄️ {freezesRemaining(streak, todayKey)}</div>
          <div class="stat-label">{t('stats.freezes')}</div>
        </div>
        <div class="stat">
          <div class="stat-value">{totalAll(history)}</div>
          <div class="stat-label">{t('stats.total')}</div>
        </div>
      </div>

      <div class="popup-links">
        <a onClick={makeCard}>{t('popup.card')}</a>
        <a onClick={() => chrome.tabs.create({ url: chrome.runtime.getURL('/options.html') })}>
          {t('popup.settings')}
        </a>
      </div>

      {cardUrl && (
        <div class="card-overlay">
          <img class="card-preview" src={cardUrl} alt={t('card.title')} />
          <div class="card-actions">
            <a class="button" href={cardUrl} download={`focusrally-week-${todayKey}.png`}>
              {t('popup.cardDownload')}
            </a>
            <button onClick={closeCard}>{t('popup.cardClose')}</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Controls(props: {
  isIdle: boolean;
  paused: boolean;
  phase: string;
  t: (k: string) => string;
  send: (type: BackgroundMessage['type']) => void;
}) {
  const { isIdle, paused, phase, t, send } = props;

  if (isIdle) {
    return (
      <div class="timer-controls">
        <button class="primary" onClick={() => send('session:start')}>
          {t('popup.start')}
        </button>
      </div>
    );
  }

  if (paused) {
    return (
      <div class="timer-controls">
        <button class="primary" onClick={() => send('session:resume')}>
          {phase === 'focus' ? t('popup.resume') : t('popup.startBreak')}
        </button>
        <button class="danger" onClick={() => send('session:stop')}>
          {t('popup.stop')}
        </button>
      </div>
    );
  }

  // Running.
  return (
    <div class="timer-controls">
      {phase === 'focus' ? (
        <button onClick={() => send('session:pause')}>{t('popup.pause')}</button>
      ) : (
        <button onClick={() => send('session:skip')}>{t('popup.skip')}</button>
      )}
      <button class="danger" onClick={() => send('session:stop')}>
        {t('popup.stop')}
      </button>
    </div>
  );
}
