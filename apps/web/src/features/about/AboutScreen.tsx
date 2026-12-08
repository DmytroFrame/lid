import { useEffect, useState } from 'react';
import { useLocation } from 'wouter';
import { Loader } from '@/components/ui/Loader';
import { useStore } from '@lid/core/store';
import { versionLabel } from '@/lib/version';
import { useT } from '@/i18n';

/** About, credits and third-party licences — shown in the app, so it also works offline and in the installed PWA. */
export function About() {
  const t = useT();
  const [, navigate] = useLocation();
  const uiLang = useStore((s) => s.settings.uiLang);
  const [licences, setLicences] = useState<string | null>(null);

  useEffect(() => {
    fetch('/licenses.txt')
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then(setLicences, () => setLicences(''));
  }, []);

  return (
    <div className="screen about">
      <header className="practice-top">
        <button className="btn-close" onClick={() => navigate('/profile')} aria-label={t.quit}>
          ←
        </button>
        <h2>{t.about}</h2>
      </header>

      <section className="card about-note">
        <p>💬 {t.feedbackNote}</p>
        <p className="muted">🤖 {t.madeWith}</p>
      </section>

      <p className="muted small">{t.aboutText}</p>
      <p className="muted small version">
        {t.version} {versionLabel(uiLang, t.builtAt)}
      </p>

      <h3>{t.sources}</h3>
      {licences === null ? <Loader /> : <pre className="licences">{licences || t.translationFailed}</pre>}
    </div>
  );
}
