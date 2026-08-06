import { useEffect, useState } from 'preact/hooks';
import { AppFooter } from '@/components/AppFooter';
import { useT, type Language } from '@/lib/i18n';
import type { BlockEntry, Settings } from '@/lib/types';
import { defaultSettings, loadSettings, saveSettings } from '@/lib/storage';
import {
  DEFAULT_BLOCKLIST,
  normalizeDomain,
  PATH_PRESETS,
  toMatchPattern,
  type PathPreset,
} from '@/lib/blocklist';

const samePaths = (a?: string[], b?: string[]) =>
  JSON.stringify(a ?? []) === JSON.stringify(b ?? []);

/** Is this entry currently shaped exactly like the preset? */
function presetActive(entry: BlockEntry, preset: PathPreset): boolean {
  return (
    samePaths(entry.blockPaths, preset.blockPaths) &&
    samePaths(entry.allowPaths, preset.allowPaths)
  );
}

export function OptionsApp() {
  const { t, lang, setLang } = useT();
  const [settings, setSettings] = useState<Settings>(defaultSettings());
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    void loadSettings().then(setSettings);
  }, []);

  async function patch(p: Partial<Settings>) {
    const next = { ...settings, ...p };
    setSettings(next);
    await saveSettings(next);
    setSaved(true);
    setTimeout(() => setSaved(false), 1200);
  }

  function num(value: string, min: number, max: number, fallback: number): number {
    const n = Math.round(Number(value));
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  const hasDomain = (domain: string) => settings.blocklist.some((e) => e.domain === domain);

  function removeDomain(domain: string) {
    void patch({ blocklist: settings.blocklist.filter((e) => e.domain !== domain) });
  }

  /** Add a curated default (host access already granted at install). */
  function addDefault(domain: string) {
    if (hasDomain(domain)) return;
    void patch({ blocklist: [...settings.blocklist, { domain }] });
  }

  /** Add a custom domain, asking for one-time host access so we can show the nudge. */
  async function addCustom() {
    setError('');
    const domain = normalizeDomain(draft);
    if (!domain) {
      setError(draft.trim() ? 'invalid' : '');
      return;
    }
    if (!hasDomain(domain)) {
      try {
        // Best-effort: if declined, the site is still blocked (native block page).
        await chrome.permissions.request({ origins: [toMatchPattern(domain)] });
      } catch {
        /* ignore — blocking still works without redirect access */
      }
      await patch({ blocklist: [...settings.blocklist, { domain }] });
    }
    setDraft('');
  }

  /** Toggle a curated path preset on/off for a listed domain. */
  function togglePreset(preset: PathPreset) {
    void patch({
      blocklist: settings.blocklist.map((e) => {
        if (e.domain !== preset.domain) return e;
        if (presetActive(e, preset)) return { domain: e.domain }; // back to full block
        return {
          domain: e.domain,
          ...(preset.blockPaths ? { blockPaths: preset.blockPaths } : {}),
          ...(preset.allowPaths ? { allowPaths: preset.allowPaths } : {}),
        };
      }),
    });
  }

  const availableDefaults = DEFAULT_BLOCKLIST.filter((d) => !hasDomain(d));
  const scalpel = settings.blocklist
    .map((entry) => ({ entry, preset: PATH_PRESETS.find((p) => p.domain === entry.domain) }))
    .filter((x): x is { entry: BlockEntry; preset: PathPreset } => !!x.preset);

  return (
    <div class="page">
      <div class="page-body">
        <h1>
          {t('options.title')}
          {saved && <span class="app-version" style={{ color: 'var(--ok)' }}>{t('options.saved')}</span>}
        </h1>

        <div class="card">
          <h2>{t('options.timer')}</h2>
          <div class="row">
            <div>
              <label>{t('options.focusLen')}</label>
              <input
                type="number"
                min={1}
                max={180}
                value={settings.focusMinutes}
                onChange={(e) =>
                  patch({ focusMinutes: num((e.target as HTMLInputElement).value, 1, 180, 25) })
                }
              />
            </div>
            <div>
              <label>{t('options.shortLen')}</label>
              <input
                type="number"
                min={1}
                max={60}
                value={settings.shortBreakMinutes}
                onChange={(e) =>
                  patch({ shortBreakMinutes: num((e.target as HTMLInputElement).value, 1, 60, 5) })
                }
              />
            </div>
          </div>
          <div class="row">
            <div>
              <label>{t('options.longLen')}</label>
              <input
                type="number"
                min={1}
                max={60}
                value={settings.longBreakMinutes}
                onChange={(e) =>
                  patch({ longBreakMinutes: num((e.target as HTMLInputElement).value, 1, 60, 15) })
                }
              />
            </div>
            <div>
              <label>{t('options.longEvery')}</label>
              <input
                type="number"
                min={2}
                max={12}
                value={settings.longBreakEvery}
                onChange={(e) =>
                  patch({ longBreakEvery: num((e.target as HTMLInputElement).value, 2, 12, 4) })
                }
              />
            </div>
          </div>
          <label class="toggle" style={{ marginTop: '12px' }}>
            <input
              type="checkbox"
              checked={settings.autoStartNext}
              onChange={(e) => patch({ autoStartNext: (e.target as HTMLInputElement).checked })}
            />
            {t('options.autoStart')}
          </label>
          <label>{t('options.escapeDelay')}</label>
          <input
            type="number"
            min={0}
            max={60}
            value={settings.escapeDelaySeconds}
            onChange={(e) =>
              patch({ escapeDelaySeconds: num((e.target as HTMLInputElement).value, 0, 60, 0) })
            }
          />
          <p class="hint">{t('options.escapeDelayHint')}</p>
          <label class="toggle" style={{ marginTop: '12px' }}>
            <input
              type="checkbox"
              checked={settings.presenceOptIn}
              onChange={(e) => patch({ presenceOptIn: (e.target as HTMLInputElement).checked })}
            />
            {t('options.presence')}
          </label>
          <p class="hint">{t('options.presenceHint')}</p>
        </div>

        <div class="card">
          <h2>{t('options.blocklist')}</h2>
          <p class="hint">{t('options.blocklistHint')}</p>
          <div class="chip-grid">
            {settings.blocklist.map((e) => (
              <span class="chip selected" key={e.domain}>
                {e.domain}
                <span class="remove" role="button" onClick={() => removeDomain(e.domain)}>
                  ×
                </span>
              </span>
            ))}
          </div>
          {availableDefaults.length > 0 && (
            <div class="chip-grid">
              {availableDefaults.map((d) => (
                <span class="chip" key={d} role="button" onClick={() => addDefault(d)}>
                  + {d}
                </span>
              ))}
            </div>
          )}
          <div class="add-domain">
            <input
              type="text"
              placeholder={t('options.addPlaceholder')}
              value={draft}
              onInput={(e) => setDraft((e.target as HTMLInputElement).value)}
              onKeyDown={(e) => e.key === 'Enter' && void addCustom()}
            />
            <button class="primary" onClick={() => void addCustom()}>
              {t('options.addDomain')}
            </button>
          </div>
          {error === 'invalid' && (
            <p class="hint" style={{ color: 'var(--danger)' }}>
              {t('options.addPlaceholder')}
            </p>
          )}
          <p class="hint" style={{ marginTop: '10px' }}>
            {t('options.customPermNote')}
          </p>
          {scalpel.length > 0 && (
            <>
              <h2>{t('options.scalpel')}</h2>
              <p class="hint">{t('options.scalpelHint')}</p>
              {scalpel.map(({ entry, preset }) => (
                <label class="toggle" key={preset.id}>
                  <input
                    type="checkbox"
                    checked={presetActive(entry, preset)}
                    onChange={() => togglePreset(preset)}
                  />
                  {t(`preset.${preset.id}`)}
                </label>
              ))}
            </>
          )}
        </div>

        <div class="card">
          <h2>{t('options.privacyTitle')}</h2>
          <p class="hint">{t('options.privacyBody')}</p>
        </div>

        <div class="card">
          <h2>{t('options.language')}</h2>
          <select value={lang} onChange={(e) => setLang((e.target as HTMLSelectElement).value as Language)}>
            <option value="en">English</option>
            <option value="pl">Polski</option>
          </select>
        </div>
      </div>

      <AppFooter />
    </div>
  );
}
