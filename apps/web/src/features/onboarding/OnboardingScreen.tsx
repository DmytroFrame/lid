import { useState } from 'react';
import { LANG_NAMES, sortLangs, STATES, UI_LANGS, type UiLang } from '@lid/shared/constants';
import { IdentityEditor, type Identity } from '@/components/profile/IdentityEditor';
import { ApiError } from '@lid/core/api';
import { createProfile, randomIdentity, restoreProfile } from '@lid/core/account';
import { isTrLang, updateSettings, useStore } from '@lid/core/store';
import { flush } from '@lid/core/sync';
import { useT } from '@/i18n';

type Step = 'welcome' | 'profile' | 'restore' | 'state';

export function Onboarding({ initial, onDone, onCancel }: { initial?: Step; onDone: () => void; onCancel?: () => void }) {
  const t = useT();
  const hasProfile = useStore((s) => s.activeId !== null);
  const state = useStore((s) => s.settings.state);
  const [step, setStep] = useState<Step>(initial ?? (hasProfile ? 'state' : 'welcome'));
  const [identity, setIdentity] = useState<Identity>(() => ({ ...randomIdentity(), name: '' }));
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const afterProfile = () => {
    flush();
    if (state) onDone();
    else setStep('state');
  };

  const submitProfile = async () => {
    setBusy(true);
    setError('');
    try {
      await createProfile({ ...identity, name: identity.name.trim() });
      afterProfile();
    } catch (e) {
      setError(e instanceof ApiError && e.status === 429 ? t.tooManyAttempts : t.offline);
    } finally {
      setBusy(false);
    }
  };

  const submitRestore = async () => {
    setBusy(true);
    setError('');
    try {
      await restoreProfile(code);
      afterProfile();
    } catch {
      setError(t.restoreFailed);
    } finally {
      setBusy(false);
    }
  };

  if (step === 'welcome') {
    return (
      <div className="screen onboarding">
        <div className="hero">
          <div className="hero-emoji">🇩🇪</div>
          <h1>{t.appName}</h1>
          <p className="muted">{t.tagline}</p>
        </div>
        <div className="field">
          <span className="field-label">{t.chooseLanguage}</span>
          <div className="lang-grid">
            {sortLangs(UI_LANGS).map((l) => (
              <button
                key={l}
                className="choice"
                // German speakers keep their current translation language; German itself isn't a target.
                onClick={() => updateSettings(isTrLang(l) ? { uiLang: l, trLang: l } : { uiLang: l })}
              >
                <span>{LANG_NAMES[l]}</span>
                <LangCheck lang={l} />
              </button>
            ))}
          </div>
        </div>
        <div className="bottom-actions">
          <button className="btn btn-primary btn-block" onClick={() => setStep('profile')}>
            {t.start}
          </button>
          <button className="btn btn-link" onClick={() => setStep('restore')}>
            {t.restore}
          </button>
        </div>
      </div>
    );
  }

  if (step === 'profile') {
    return (
      <div className="screen onboarding">
        {onCancel && (
          <button className="btn-close" onClick={onCancel} aria-label={t.quit}>
            ✕
          </button>
        )}
        <h2>{t.createProfile}</h2>
        <IdentityEditor value={identity} onChange={setIdentity} />
        {error && <p className="error">{error}</p>}
        <div className="bottom-actions">
          <button className="btn btn-primary btn-block" disabled={busy || identity.name.trim().length < 2} onClick={submitProfile}>
            {t.continue}
          </button>
          <button className="btn btn-link" onClick={() => setStep('restore')}>
            {t.restore}
          </button>
        </div>
      </div>
    );
  }

  if (step === 'restore') {
    return (
      <div className="screen onboarding">
        <h2>{t.restore}</h2>
        <p className="muted">{t.restoreHint}</p>
        <label className="field">
          <span className="field-label">{t.restoreCode}</span>
          <textarea className="input mono" rows={3} value={code} onChange={(e) => setCode(e.target.value)} spellCheck={false} />
        </label>
        {error && <p className="error">{error}</p>}
        <div className="bottom-actions">
          <button className="btn btn-primary btn-block" disabled={busy || code.trim().length < 20} onClick={submitRestore}>
            {t.continue}
          </button>
          <button className="btn btn-link" onClick={() => setStep('profile')}>
            {t.createProfile}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="screen onboarding">
      <h2>{t.chooseState}</h2>
      <p className="muted">{t.chooseStateHint}</p>
      <StatePicker
        value={state}
        onChange={(st) => {
          updateSettings({ state: st });
          onDone();
        }}
      />
    </div>
  );
}

function LangCheck({ lang }: { lang: UiLang }) {
  const current = useStore((s) => s.settings.uiLang);
  return current === lang ? <span className="check">✓</span> : null;
}

export function StatePicker({ value, onChange }: { value: string | null; onChange: (code: string) => void }) {
  return (
    <div className="state-grid">
      {Object.entries(STATES).map(([code, name]) => (
        <button key={code} className={`choice ${value === code ? 'selected' : ''}`} onClick={() => onChange(code)}>
          <img src={`/states/${name}.svg`} alt="" width={28} height={28} loading="lazy" />
          <span>{name}</span>
        </button>
      ))}
    </div>
  );
}
