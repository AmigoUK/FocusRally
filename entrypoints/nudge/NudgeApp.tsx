import { useEffect, useState } from 'preact/hooks';
import { AppFooter } from '@/components/AppFooter';
import { useT } from '@/lib/i18n';
import { sendToBackground } from '@/lib/messages';
import type { TimerState } from '@/lib/types';
import { formatMMSS, remainingSeconds } from '@/lib/timer';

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
  const target = getTarget();

  useEffect(() => {
    void sendToBackground({ type: 'timer:query' }).then(({ state }) => {
      setState(state);
      setLoaded(true);
    });
    const tick = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(tick);
  }, []);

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
      <div class="nudge-actions">
        <button class="primary" onClick={backToWork}>
          {t('nudge.back')}
        </button>
        <button onClick={breakAndGo}>{t('nudge.enter')}</button>
        <span class="nudge-break">{t('nudge.enterNote')}</span>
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
