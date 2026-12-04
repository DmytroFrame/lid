import { useMemo, useState } from 'react';
import { AVATAR_COLORS } from '@lid/shared/constants';
import { ago, api, pct } from '../api';
import { fmt, locale, useT } from '../i18n';
import { useData } from '../useData';

type UserRow = {
  id: string;
  name: string;
  emoji: string;
  color: number;
  role: 'student' | 'teacher';
  banned: boolean;
  total: number;
  wrong: number;
  streak: number;
  bestStreak: number;
  createdAt: number;
  lastActive: number | null;
  answersAll: number;
  translated: number;
};
type SortKey = 'name' | 'answersAll' | 'accuracy' | 'translation' | 'streak' | 'lastActive' | 'createdAt';

const value = (u: UserRow, k: SortKey): number | string => {
  switch (k) {
    case 'name':
      return u.name.toLowerCase();
    case 'accuracy':
      return u.total ? (u.total - u.wrong) / u.total : -1;
    case 'translation':
      return u.answersAll ? u.translated / u.answersAll : -1;
    default:
      return u[k] ?? 0;
  }
};

export function Avatar({ emoji, color, size = 28 }: { emoji: string; color: number; size?: number }) {
  const [from, to] = AVATAR_COLORS[color] ?? AVATAR_COLORS[0];
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.56, background: `linear-gradient(160deg, ${from}, ${to})` }}>
      {emoji}
    </span>
  );
}

export function Users() {
  const t = useT();
  const { data, error, reload } = useData<UserRow[]>('/users');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'lastActive', desc: true });
  const [open, setOpen] = useState<string | null>(null);

  const rows = useMemo(() => {
    const list = (data ?? []).filter((u) => !q || u.name.toLowerCase().includes(q.toLowerCase()) || u.id.startsWith(q));
    return list.sort((a, b) => {
      const x = value(a, sort.key);
      const y = value(b, sort.key);
      return (x < y ? -1 : x > y ? 1 : 0) * (sort.desc ? -1 : 1);
    });
  }, [data, q, sort]);

  if (error) return <p className="error">{error}</p>;
  if (!data) return <div className="spinner" />;

  const th = (key: SortKey, label: string, num = false) => (
    <th className={num ? 'num' : ''} onClick={() => setSort((s) => ({ key, desc: s.key === key ? !s.desc : true }))}>
      {label} {sort.key === key ? (sort.desc ? '↓' : '↑') : ''}
    </th>
  );

  return (
    <div>
      <h1>
        {t.navUsers} · {data.length}
      </h1>
      <input className="search" placeholder={t.searchUsers} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              {th('name', t.colMember)}
              <th>{t.colRole}</th>
              {th('answersAll', t.colAnswers, true)}
              {th('accuracy', t.colCorrect, true)}
              {th('translation', t.colTranslated, true)}
              {th('streak', t.colStreak, true)}
              {th('lastActive', t.colActive)}
              {th('createdAt', t.colCreated)}
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id} className={`clickable ${u.banned ? 'banned' : ''}`} onClick={() => setOpen(u.id)}>
                <td>
                  <span className="who">
                    <Avatar emoji={u.emoji} color={u.color} /> {u.name}
                  </span>
                </td>
                <td>
                  {u.role === 'teacher' ? <span className="badge teacher">🎤 {t.teacher}</span> : <span className="badge">{t.student}</span>}
                  {u.banned && <span className="badge banned">⛔ {t.banned}</span>}
                </td>
                <td className="num">{u.answersAll}</td>
                <td className="num">{pct(u.total - u.wrong, u.total)}</td>
                <td className="num">{pct(u.translated, u.answersAll)}</td>
                <td className="num">🔥 {u.streak}</td>
                <td>{ago(u.lastActive)}</td>
                <td>{new Date(u.createdAt).toLocaleDateString(locale())}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {open && (
        <UserDetail
          id={open}
          onClose={() => setOpen(null)}
          onChanged={() => {
            reload();
          }}
        />
      )}
    </div>
  );
}

type Detail = {
  profile: Omit<UserRow, 'answersAll' | 'translated'> & { today: string | null; todayCount: number };
  weakest: { qid: string; n: number; wrong: number; translated: number; text: string }[];
  questionsSeen: number;
  exams: { id: string; ts: number; score: number; total: number; durationS: number }[];
  vocab: number;
  cards: number;
};

function UserDetail({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const t = useT();
  const { data, error, reload } = useData<Detail>(`/users/${id}`);
  const [name, setName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const act = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setMsg('');
    try {
      await fn();
      setMsg(done);
      reload();
      onChanged();
    } catch (e) {
      setMsg(fmt(t.error, { e: (e as Error).message }));
    } finally {
      setBusy(false);
    }
  };
  const patch = (body: object, done: string) => act(() => api(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(body) }), done);

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>
        <button className="close" onClick={onClose}>
          ✕
        </button>
        {error && <p className="error">{error}</p>}
        {!data ? (
          <div className="spinner" />
        ) : (
          <>
            <header className="drawer-head">
              <Avatar emoji={data.profile.emoji} color={data.profile.color} size={56} />
              <div>
                <h2>{data.profile.name}</h2>
                <code className="muted">{data.profile.id}</code>
              </div>
            </header>

            <section>
              <h3>{t.name}</h3>
              <div className="row">
                <input value={name ?? data.profile.name} onChange={(e) => setName(e.target.value)} maxLength={24} />
                <button disabled={busy || !name || name === data.profile.name} onClick={() => patch({ name }, t.nameChanged)}>
                  {t.save}
                </button>
              </div>
            </section>

            <section>
              <h3>{t.roleAccess}</h3>
              <div className="row">
                <select value={data.profile.role} disabled={busy} onChange={(e) => patch({ role: e.target.value }, t.roleChanged)}>
                  <option value="student">{t.roleStudent}</option>
                  <option value="teacher">{t.roleTeacher}</option>
                </select>
                <button
                  className={data.profile.banned ? '' : 'danger'}
                  disabled={busy}
                  onClick={() => patch({ banned: !data.profile.banned }, data.profile.banned ? t.unbannedDone : t.bannedDone)}
                >
                  {data.profile.banned ? t.unban : t.ban}
                </button>
              </div>
              <p className="muted small">{t.banHint}</p>
            </section>

            <section className="facts">
              <div>
                <b>{data.profile.total}</b> {t.inRanking}
              </div>
              <div>
                <b>{pct(data.profile.total - data.profile.wrong, data.profile.total)}</b> {t.correct}
              </div>
              <div>
                <b>{data.questionsSeen}</b> {t.distinctQuestions}
              </div>
              <div>
                <b>{data.vocab}</b> {t.dictWords}
              </div>
              <div>
                <b>{data.cards}</b> {t.cards}
              </div>
              <div>
                <b>🔥 {data.profile.bestStreak}</b> {t.bestStreak}
              </div>
            </section>

            <section>
              <h3>{t.hardest}</h3>
              {data.weakest.length === 0 ? (
                <p className="muted">{t.noMistakes}</p>
              ) : (
                <div className="table-wrap">
                  <table className="table compact">
                    <tbody>
                      {data.weakest.map((w) => (
                        <tr key={w.qid}>
                          <td className="num">#{w.qid}</td>
                          <td>{w.text}</td>
                          <td className="num">
                            {w.wrong}/{w.n} ✗
                          </td>
                          <td className="num">🌐 {pct(w.translated, w.n)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section>
              <h3>{t.exams}</h3>
              {data.exams.length === 0 ? (
                <p className="muted">{t.none}</p>
              ) : (
                data.exams.map((e) => (
                  <div key={e.id} className="exam">
                    <b className={e.score >= 17 ? 'ok' : 'bad'}>
                      {e.score}/{e.total}
                    </b>{' '}
                    {new Date(e.ts).toLocaleString(locale())} · ⏱ {Math.round(e.durationS / 60)} {t.min}
                  </div>
                ))
              )}
            </section>

            <section className="danger-zone">
              <h3>{t.dangerZone}</h3>
              <button
                disabled={busy}
                onClick={() => confirm(t.resetConfirm) && act(() => api(`/users/${id}/reset`, { method: 'POST' }), t.resetDone)}
              >
                {t.reset}
              </button>
              <button
                className="danger"
                disabled={busy}
                onClick={() =>
                  confirm(fmt(t.deleteConfirm, { name: data.profile.name })) &&
                  act(() => api(`/users/${id}`, { method: 'DELETE' }), t.deleted).then(onClose)
                }
              >
                {t.deleteAccount}
              </button>
            </section>
            {msg && <p className="toast">{msg}</p>}
          </>
        )}
      </aside>
    </div>
  );
}
