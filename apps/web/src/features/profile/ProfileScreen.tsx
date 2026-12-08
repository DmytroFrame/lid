import { versionLabel } from '@/lib/version';
import { haptic } from '@/lib/haptics';
import { Link } from 'wouter';
import { useState } from 'react';
import { LANG_NAMES, sortLangs, STATES, TR_LANGS, UI_LANGS, type Lang, type UiLang } from '@lid/shared/constants';
import { Avatar } from '@/components/profile/Avatar';
import { IdentityEditor, type Identity } from '@/components/profile/IdentityEditor';
import { deleteAccount, recoveryCode, removeProfile } from '@lid/core/account';
import { api } from '@lid/core/api';
import { activeExams, activeProfile, setState, updateSettings, useStore, type Numbering } from '@lid/core/store';
import { accuracy, displayStats, flush, pullProgress, refreshStats } from '@lid/core/sync';
import { useT } from '@/i18n';
import { NotificationSettings } from '@/features/notifications/NotificationSettings';

export function Profile({ onAddProfile }: { onAddProfile: () => void }) {
  const t = useT();
  const profile = useStore(activeProfile)!;
  const profiles = useStore((s) => s.profiles);
  const settings = useStore((s) => s.settings);
  const stats = useStore(displayStats);
  const exams = useStore(activeExams);
  const usage = useStore((s) => (s.activeId ? s.usage[s.activeId] : undefined));
  const uiLang = useStore((s) => s.settings.uiLang);
  const [editing, setEditing] = useState<Identity | null>(null);
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saveError, setSaveError] = useState(false);

  const save = async () => {
    if (!editing) return;
    const next = { ...editing, name: editing.name.trim() };
    try {
      await api.updateMe(profile, next);
      setState((s) => ({ ...s, profiles: s.profiles.map((p) => (p.id === profile.id ? { ...p, ...next } : p)) }));
      setEditing(null);
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(recoveryCode(profile));
      setCopied(true);
    } catch {
      setShowCode(true); // clipboard blocked: the code stays visible for manual copying
      return;
    }
    setTimeout(() => setCopied(false), 1500);
  };

  if (editing) {
    return (
      <div className="screen">
        <IdentityEditor value={editing} onChange={setEditing} />
        {saveError && <p className="error">{t.offline}</p>}
        <div className="bottom-actions">
          <button className="btn btn-primary btn-block" disabled={editing.name.trim().length < 2} onClick={save}>
            {t.save}
          </button>
          <button className="btn btn-link" onClick={() => setEditing(null)}>
            ✕
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="screen profile">
      <button className="profile-head" onClick={() => setEditing({ name: profile.name, emoji: profile.emoji, color: profile.color })}>
        <Avatar emoji={profile.emoji} color={profile.color} size={88} />
        <h2>
          {profile.name} <span className="muted small">✏️</span>
        </h2>
      </button>

      <section className="card stats-row">
        <div className="stat">
          <b>🔥 {stats.streak}</b>
          <span>{t.dayStreak}</span>
        </div>
        <div className="stat">
          <b>🏅 {stats.bestStreak}</b>
          <span>{t.bestStreak}</span>
        </div>
        <div className="stat">
          <b>{accuracy(stats.total, stats.wrong)}</b>
          <span>{t.accuracy}</span>
        </div>
      </section>
      {usage && usage.answers > 0 && (
        <p className="usage-line muted small">
          🌐 {t.translationUsage}: <b>{Math.round((usage.translated / usage.answers) * 100)}%</b> ({usage.translated}/{usage.answers}{' '}
          {t.ofAnswers})
        </p>
      )}

      <h3>{t.examHistory}</h3>
      <section className="card exam-list">
        {exams.length === 0 && <p className="muted small">{t.noExams}</p>}
        {exams.slice(0, 10).map((e) => (
          <div key={e.id} className="exam-row">
            <span className={`exam-score ${e.score >= 17 ? 'ok' : 'bad'}`}>
              {e.score}/{e.total}
            </span>
            <span className="exam-date">
              {new Date(e.ts).toLocaleDateString(uiLang, { day: 'numeric', month: 'short' })}
              <small className="muted">
                {' '}
                · ⏱ {Math.floor(e.durationS / 60)}:{String(e.durationS % 60).padStart(2, '0')}
              </small>
            </span>
            <span>{e.score >= 17 ? '✅' : '❌'}</span>
          </div>
        ))}
      </section>

      <h3>{t.notifications}</h3>
      <section className="card settings">
        <NotificationSettings />
      </section>

      <h3>{t.settings}</h3>
      <section className="card settings">
        <label className="setting">
          <span>{t.interfaceLanguage}</span>
          <select value={settings.uiLang} onChange={(e) => updateSettings({ uiLang: e.target.value as UiLang })}>
            {sortLangs(UI_LANGS).map((l) => (
              <option key={l} value={l}>
                {LANG_NAMES[l]}
              </option>
            ))}
          </select>
        </label>
        <label className="setting">
          <span>{t.translationLanguage}</span>
          <select value={settings.trLang} onChange={(e) => updateSettings({ trLang: e.target.value as Lang })}>
            {sortLangs(TR_LANGS).map((l) => (
              <option key={l} value={l}>
                {LANG_NAMES[l]}
              </option>
            ))}
          </select>
        </label>
        <label className="setting">
          <span>{t.vibration}</span>
          <input
            type="checkbox"
            className="switch"
            checked={settings.vibration}
            onChange={(e) => {
              updateSettings({ vibration: e.target.checked });
              if (e.target.checked) haptic('success');
            }}
          />
        </label>
        <label className="setting">
          <span>{t.numbering}</span>
          <select value={settings.numbering} onChange={(e) => updateSettings({ numbering: e.target.value as Numbering })}>
            <option value="2025">{t.numbering2025}</option>
            <option value="2014">{t.numbering2014}</option>
          </select>
        </label>
        <label className="setting">
          <span>{t.state}</span>
          <select value={settings.state ?? ''} onChange={(e) => updateSettings({ state: e.target.value })}>
            {Object.entries(STATES).map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </section>

      <h3>{t.switchProfile}</h3>
      <section className="card">
        {profiles.map((p) => (
          <button
            key={p.id}
            className={`profile-row ${p.id === profile.id ? 'on' : ''}`}
            onClick={() => {
              setState((s) => ({ ...s, activeId: p.id }));
              refreshStats();
              pullProgress({ force: true });
            }}
          >
            <Avatar emoji={p.emoji} color={p.color} size={32} />
            <span>{p.name}</span>
            {p.id === profile.id && <span className="check">✓</span>}
          </button>
        ))}
        <button className="profile-row" onClick={onAddProfile}>
          <span className="add-icon">＋</span>
          <span>{t.addProfile}</span>
        </button>
      </section>

      <h3>{t.recoveryCode}</h3>
      <section className="card">
        <p className="muted small">{t.recoveryHint}</p>
        {showCode ? (
          <code className="code-box" onClick={copy}>
            {recoveryCode(profile)}
          </code>
        ) : (
          <button className="btn btn-ghost btn-block" onClick={() => setShowCode(true)}>
            🔑 {t.recoveryCode}
          </button>
        )}
        {showCode && (
          <button className="btn btn-ghost btn-block" onClick={copy}>
            {copied ? t.copied : t.copy}
          </button>
        )}
      </section>

      <h3>{t.about}</h3>
      <section className="card">
        <p className="muted small">{t.aboutText}</p>
        <p className="small">💬 {t.feedbackNote}</p>
        <p className="small muted">🤖 {t.madeWith}</p>
        <p className="small muted version">
          {t.version} {versionLabel(settings.uiLang, t.builtAt)}
        </p>
        <Link className="topic-learn" href="/about">
          📄 {t.sources}
        </Link>
      </section>

      <button
        className="btn btn-link danger"
        onClick={async () => {
          if (!confirm(t.removeConfirm)) return;
          await flush(); // don't lose answers that haven't been uploaded yet
          removeProfile(profile.id);
        }}
      >
        {t.removeFromDevice}
      </button>
      <button
        className="btn btn-link danger small"
        onClick={async () => {
          if (!confirm(t.deleteAccountConfirm)) return;
          try {
            await deleteAccount(profile);
          } catch {
            alert(t.offline);
          }
        }}
      >
        {t.deleteAccount}
      </button>
    </div>
  );
}
