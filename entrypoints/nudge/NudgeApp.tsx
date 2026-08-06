import { useEffect, useState } from 'preact/hooks';
import { AppFooter } from '@/components/AppFooter';
import { useT } from '@/lib/i18n';
import { sendToBackground } from '@/lib/messages';
import type { ParkReason, Settings, TimerState } from '@/lib/types';
import { formatMMSS, remainingSeconds } from '@/lib/timer';
import { escapeDelayFor, escapesToday, PARK_REASONS } from '@/lib/parking';
import { defaultSettings, loadEscapes, loadSettings } from '@/lib/storage';
import { localDayKey } from '@/lib/dates';

/**
 * The blocked-site interstitial. The blocker redirects here via a DNR rule that
 * preserves the original URL as `?target=<raw url>` (not percent-encoded, so we
 * slice it rather than use URLSearchParams — the URL may contain its own `?`/`&`).
 */
function getTarget(): string | null {
  const marker = '?target=';
  const i = location.href.indexOf(marker);
  if (i < 0) return null;
  const raw = location.href.slice(i + marker.length);
  try {
    const u = new URL(raw);
    if (u.protocol === 'http:' || u.protocol === 'https:') return raw;
  } catch {
    /* not a usable URL */
  }
  return null;
}

export function NudgeApp() {
  const { t } = useT();
  const [state, setState] = useState<TimerState | null>(null);
  const [now, setNow] = useState(Date.now());
  const [loaded, setLoaded] = useState(false);
  const [parked, setParked] = useState(false);
  const [escapes, setEscapes] = useState(0);
  const [settings, setSettings] = useState<Settings>(defaultSettings());
  const [countdown, setCountdown] = useState<number | null>(null);
  const target = getTarget();

  useEffect(() => {
    void sendToBackground({ type: 'timer:query' }).then(({ state }) => {
      setState(state);
      setLoaded(true);
    });
    void loadEscapes().then((c) => setEscapes(escapesToday(c, localDayKey(new Date()))));
    void loadSettings().then(setSettings);
    const tick = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(tick);
  }, []);

  // The self-chosen escape delay: count down, then let the user through —
  // unless the impulse got parked in the meantime.
  useEffect(() => {
    if (countdown === null || parked) return;
    if (countdown <= 0) {
      void breakAndGo();
      return;
    }
    const id = window.setTimeout(() => setCountdown(countdown - 1), 1000);
    return () => window.clearTimeout(id);
  }, [countdown, parked]);

  const focusing = !!state && state.phase === 'focus' && !state.paused;

  function backToWork() {
    if (history.length > 1) history.back();
    else window.close();
  }

  async function breakAndGo() {
    await sendToBackground({ type: 'nudge:break' });
    if (target) location.href = target;
    else backToWork();
  }

  /** One tap: name the impulse, park it for the break, return to work. */
  async function park(reason: ParkReason) {
    setParked(true);
    setCountdown(null); // parking wins over a pending escape countdown
    await sendToBackground({ type: 'nudge:park', reason, targetUrl: target ?? undefined });
    window.setTimeout(backToWork, 900);
  }

  /** "Go anyway" — instant unless the user configured an escalating delay. */
  function requestEscape() {
    const delay = escapeDelayFor(settings.escapeDelaySeconds, escapes);
    if (delay <= 0) void breakAndGo();
    else setCountdown(delay);
  }

  // Session already ended (or never focus) — don't hold the user hostage.
  if (loaded && !focusing) {
    return (
      <Shell>
        <div class="nudge-emoji">✅</div>
        <h1>{t('nudge.idleTitle')}</h1>
        <p class="nudge-note">{t('nudge.idleBody')}</p>
        <div class="nudge-actions">
          {target && (
            <button class="primary" onClick={() => (location.href = target)}>
              {t('nudge.go')}
            </button>
          )}
          <button onClick={backToWork}>{t('nudge.back')}</button>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <div class="nudge-emoji">🎯</div>
      <h1>{t('nudge.title')}</h1>
      <div class="nudge-remaining">
        {state ? formatMMSS(remainingSeconds(state, now)) : '—'}
      </div>
      <p class="nudge-note">{t('nudge.remaining')}</p>

      {parked ? (
        <p class="park-confirm">{t('nudge.parked')}</p>
      ) : (
        <div class="park">
          <p class="park-title">{t('nudge.whyTitle')}</p>
          <div class="park-row">
            {PARK_REASONS.map((r) => (
              <button key={r} class="park-chip" onClick={() => void park(r)}>
                {t(`nudge.reason.${r}`)}
              </button>
            ))}
          </div>
          <p class="park-hint">{t('nudge.parkHint')}</p>
        </div>
      )}

      <div class="nudge-actions">
        <button class="primary" onClick={backToWork}>
          {t('nudge.back')}
        </button>
        {countdown !== null ? (
          <button disabled>{t('nudge.enterIn', { s: countdown })}</button>
        ) : (
          <button onClick={requestEscape}>{t('nudge.enter')}</button>
        )}
        <span class="nudge-break">
          {t('nudge.enterNote')}
          {escapes > 0 ? ` ${t('nudge.escapeCount', { n: escapes + 1 })}` : ''}
        </span>
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: preact.ComponentChildren }) {
  return (
    <div class="nudge">
      <div class="nudge-card">
        {children}
        <AppFooter />
      </div>
    </div>
  );
}
