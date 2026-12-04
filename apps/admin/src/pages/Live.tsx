import { useEffect } from 'react';
import { api } from '../api';
import { fmt, locale, useT } from '../i18n';
import { useData } from '../useData';

type LiveData = {
  state: { phase: string; teacher: { name: string; emoji: string } | null; qid: string | null; online: number };
  rounds: {
    id: string;
    sessionId: string;
    qid: string;
    text: string;
    startedAt: number;
    closedAt: number;
    correct: number;
    counts: number[];
    teacher: string;
    voters: { id: string; name: string; emoji: string; choice: number }[];
  }[];
};
const PHASES = { idle: 'phaseIdle', waiting: 'phaseWaiting', question: 'phaseQuestion', results: 'phaseResults' } as const;
const LETTERS = ['A', 'B', 'C', 'D'];

export function Live() {
  const t = useT();
  const { data, error, reload } = useData<LiveData>('/live');
  useEffect(() => {
    const t = setInterval(reload, 5000);
    return () => clearInterval(t);
  }, [reload]);
  if (error) return <p className="error">{error}</p>;
  if (!data) return <div className="spinner" />;
  const s = data.state;
  return (
    <div>
      <h1>{t.navLive}</h1>
      <section className="panel live-now">
        <div>
          <b>{t.now}</b> {s.phase in PHASES ? t[PHASES[s.phase as keyof typeof PHASES]] : s.phase}
          {s.teacher && <> · {fmt(t.ledBy, { who: `${s.teacher.emoji} ${s.teacher.name}` })}</>} · 👥 {fmt(t.online, { n: s.online })}
        </div>
        {s.phase !== 'idle' && (
          <button className="danger" onClick={() => confirm(t.endConfirm) && api('/live/end', { method: 'POST' }).then(reload)}>
            {t.endTest}
          </button>
        )}
      </section>
      <h2>{t.roundsHistory}</h2>
      {data.rounds.length === 0 && <p className="muted">{t.noRounds}</p>}
      {data.rounds.map((r) => {
        const total = r.counts.reduce((a, b) => a + b, 0);
        return (
          <section key={r.id} className="panel round">
            <div className="muted small">
              {new Date(r.startedAt).toLocaleString(locale())} · {r.teacher} · {fmt(t.votes, { n: total })}
            </div>
            <h3>
              #{r.qid} {r.text}
            </h3>
            {r.counts.map((n, i) => (
              <div key={i} className={`round-row ${i === r.correct ? 'correct' : ''}`}>
                <span className="letter">{LETTERS[i]}</span>
                <span className="meter wide">
                  <span style={{ width: `${total ? (n / total) * 100 : 0}%` }} />
                </span>
                <span className="num">
                  {n} · {total ? Math.round((n / total) * 100) : 0}%
                </span>
                <span className="voters">
                  {r.voters
                    .filter((v) => v.choice === i)
                    .map((v) => `${v.emoji} ${v.name}`)
                    .join(', ')}
                </span>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
