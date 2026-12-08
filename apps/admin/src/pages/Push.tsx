import { useState } from 'react';
import { api } from '../api';
import { fmt, locale, useT } from '../i18n';
import { useData } from '../useData';

type PushData = {
  stats: { devices: number; users: number; daily: number; streak: number; live: number; web: number; android: number; ios: number };
  log: {
    id: string;
    ts: number;
    kind: 'live' | 'broadcast';
    title: string;
    body: string;
    audience: string;
    queued: number;
    sent: number;
    failed: number;
  }[];
};
type Audience = 'all' | 'students' | 'teachers';

export function Push() {
  const t = useT();
  const { data, error, reload } = useData<PushData>('/push');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<Audience>('all');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const audienceLabel = (a: string) =>
    ({ all: t.audienceAll, students: t.audienceStudents, teachers: t.audienceTeachers, offline: t.audienceOffline })[
      a
    ] ?? (a.startsWith('users:') ? fmt(t.audienceUsers, { n: a.slice(6) }) : a);
  if (error) return <p className="error">{error}</p>;
  if (!data) return <div className="spinner" />;
  const s = data.stats;

  const send = async () => {
    if (!confirm(t.sendConfirm)) return;
    setBusy(true);
    setMsg('');
    try {
      const { queued } = await api<{ queued: number }>('/push/broadcast', {
        method: 'POST',
        body: JSON.stringify({ title, body, audience }),
      });
      setMsg(fmt(t.sent, { n: queued }));
      setTitle('');
      setBody('');
      setTimeout(reload, 1500);
    } catch (e) {
      setMsg(fmt(t.error, { e: (e as Error).message }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <h1>{t.pushTitle}</h1>
      <p className="muted">{t.pushHint}</p>
      <div className="tiles">
        <Tile label={t.devices} value={s.devices} sub={`${fmt(t.devicesSub, { n: s.users })} · Web ${s.web} · Android ${s.android} · iOS ${s.ios}`} />
        <Tile label={t.dailyOn} value={s.daily} />
        <Tile label={t.streakOn} value={s.streak} />
        <Tile label={t.liveOn} value={s.live} />
      </div>

      <section className="panel compose">
        <h2>{t.compose}</h2>
        <input placeholder={t.msgTitle} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
        <textarea
          placeholder={t.msgBody}
          value={body}
          maxLength={300}
          rows={3}
          onChange={(e) => setBody(e.target.value)}
        />
        <div className="row">
          <label className="muted">{t.audience}</label>
          <select value={audience} onChange={(e) => setAudience(e.target.value as Audience)}>
            <option value="all">{t.audienceAll}</option>
            <option value="students">{t.audienceStudents}</option>
            <option value="teachers">{t.audienceTeachers}</option>
          </select>
          <button className="primary" disabled={busy || !title.trim() || !body.trim() || !s.devices} onClick={send}>
            {t.send}
          </button>
        </div>
        {/* Preview, roughly as it appears on a lock screen. */}
        {(title || body) && (
          <div className="notif-preview">
            <img src="/icon.svg" alt="" width={20} height={20} />
            <div>
              <b>{title}</b>
              <p>{body}</p>
            </div>
          </div>
        )}
        {msg && <p className="muted">{msg}</p>}
      </section>

      <h2>{t.history}</h2>
      {data.log.length === 0 && <p className="muted">{t.noHistory}</p>}
      {data.log.map((l) => (
        <section key={l.id} className="panel push-log">
          <div className="muted small">
            {new Date(l.ts).toLocaleString(locale())} ·{' '}
            <span className="badge">{l.kind === 'live' ? t.kindLive : t.kindBroadcast}</span>
            {audienceLabel(l.audience)}
          </div>
          <b>{l.title}</b>
          <p>{l.body}</p>
          <div className="muted small">{fmt(t.delivered, { sent: l.sent, failed: l.failed, queued: l.queued })}</div>
        </section>
      ))}
    </div>
  );
}

function Tile({ label, value, sub }: { label: string; value: number; sub?: string }) {
  return (
    <div className="tile">
      <span className="tile-label">{label}</span>
      <b className="tile-value">{value}</b>
      {sub && <span className="tile-sub">{sub}</span>}
    </div>
  );
}
