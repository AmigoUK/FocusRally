import { useState } from 'preact/hooks';
import { AppFooter } from '@/components/AppFooter';
import { useT } from '@/lib/i18n';
import { sendToBackground } from '@/lib/messages';

const STEPS = [
  { emoji: '🎯', title: 'onb.1.title', body: 'onb.1.body' },
  { emoji: '🔔', title: 'onb.2.title', body: 'onb.2.body' },
  { emoji: '🔥', title: 'onb.3.title', body: 'onb.3.body' },
];

export function OnboardingApp() {
  const { t } = useT();
  const [step, setStep] = useState(0);
  const isLast = step === STEPS.length - 1;
  const current = STEPS[step];

  async function start() {
    await sendToBackground({ type: 'session:start' });
    window.close();
  }

  return (
    <div class="onb">
      <div class="onb-card">
        <div class="onb-emoji">{current.emoji}</div>
        <h1>{t(current.title)}</h1>
        <p class="hint" style={{ fontSize: '14px' }}>
          {t(current.body)}
        </p>

        <div class="onb-dots">
          {STEPS.map((_, i) => (
            <span class={`onb-dot ${i === step ? 'active' : ''}`} key={i} />
          ))}
        </div>

        <div class="onb-actions">
          {step > 0 && <button onClick={() => setStep(step - 1)}>{t('onb.back')}</button>}
          {isLast ? (
            <button class="primary" onClick={() => void start()}>
              {t('onb.start')}
            </button>
          ) : (
            <button class="primary" onClick={() => setStep(step + 1)}>
              {t('onb.next')}
            </button>
          )}
        </div>
        {!isLast && (
          <div class="onb-actions" style={{ marginTop: '12px' }}>
            <a class="hint" style={{ cursor: 'pointer' }} onClick={() => void start()}>
              {t('onb.skip')}
            </a>
          </div>
        )}

        <AppFooter />
      </div>
    </div>
  );
}
