import { useState } from 'react';
import { DEFAULT_REMIND_AT } from '@lid/shared/push';
import { disablePush, enablePush, pushSupport, sendTestPush, usePushSubscribed } from '@/lib/push';
import { updateSettings, useStore } from '@lid/core/store';
import { useT } from '@/i18n';

/** 06:00 … 22:00 every 30 minutes. */
const TIMES = Array.from({ length: 33 }, (_, i) => 6 * 60 + i * 30);
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Profile → Notifications: turn push on/off for this device and choose what to receive. */
export function NotificationSettings() {
  const t = useT();
  const prefs = useStore((s) => s.settings.push);
  const subscribed = usePushSubscribed();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const support = pushSupport();
  const set = (patch: Partial<typeof prefs>) => updateSettings({ push: { ...prefs, ...patch } });

  if (support !== 'ok') {
    const text = support === 'install' ? t.pushInstallHint : support === 'denied' ? t.pushDenied : t.pushUnsupported;
    return <p className="muted small push-note">{text}</p>;
  }
  if (!subscribed) {
    return (
      <>
        <button
          className="btn btn-primary push-enable"
          disabled={busy || subscribed === null}
          onClick={async () => {
            setBusy(true);
            setNote('');
            const ok = await enablePush().catch(() => false);
            if (!ok) setNote(pushSupport() === 'denied' ? t.pushDenied : t.pushFailed);
            setBusy(false);
          }}
        >
          🔔 {t.pushEnable}
        </button>
        {note && <p className="muted small push-note">{note}</p>}
      </>
    );
  }
  return (
    <>
      <label className="setting">
        <span>{t.pushDaily}</span>
        <select
          value={prefs.remindAt ?? 'off'}
          onChange={(e) => set({ remindAt: e.target.value === 'off' ? null : Number(e.target.value) })}
        >
          <option value="off">{t.off}</option>
          {TIMES.map((m) => (
            <option key={m} value={m}>
              {hhmm(m)}
            </option>
          ))}
        </select>
      </label>
      <label className="setting">
        <span>
          {t.pushStreak}
          <small className="setting-hint">{t.pushStreakHint}</small>
        </span>
        <input
          type="checkbox"
          className="switch"
          checked={prefs.streakAlerts}
          onChange={(e) => set({ streakAlerts: e.target.checked })}
        />
      </label>
      <label className="setting">
        <span>
          {t.pushLive}
          <small className="setting-hint">{t.pushLiveHint}</small>
        </span>
        <input
          type="checkbox"
          className="switch"
          checked={prefs.liveAlerts}
          onChange={(e) => set({ liveAlerts: e.target.checked })}
        />
      </label>
      <div className="push-actions">
        <button
          className="btn btn-link"
          onClick={() =>
            sendTestPush().then(
              () => setNote(t.pushTestSent),
              () => setNote('…'),
            )
          }
        >
          {t.pushTest}
        </button>
        <button
          className="btn btn-link danger"
          onClick={() => {
            void disablePush();
            set({ remindAt: DEFAULT_REMIND_AT });
          }}
        >
          {t.pushDisable}
        </button>
      </div>
      {note && <p className="muted small">{note}</p>}
    </>
  );
}

/** Home screen card offering notifications once the learner has started (dismissable). */
export function PushPrompt({ show }: { show: boolean }) {
  const t = useT();
  const dismissed = useStore((s) => s.settings.pushPromptDismissed);
  const subscribed = usePushSubscribed();
  const support = pushSupport();
  if (!show || dismissed || subscribed !== false || (support !== 'ok' && support !== 'install')) return null;
  const close = () => updateSettings({ pushPromptDismissed: true });
  return (
    <section className="card push-prompt">
      <div className="push-prompt-title">{t.pushPromptTitle}</div>
      <p className="muted small">{support === 'install' ? t.pushInstallHint : t.pushPromptBody}</p>
      <div className="push-actions">
        {support === 'ok' && (
          <button className="btn btn-primary" onClick={() => void enablePush().then((ok) => ok && close())}>
            🔔 {t.pushEnable}
          </button>
        )}
        <button className="btn btn-link" onClick={close}>
          {t.notNow}
        </button>
      </div>
    </section>
  );
}
