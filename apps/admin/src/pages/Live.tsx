import { useEffect } from 'react';
import { api } from '../api';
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
const PHASES: Record<string, string> = { idle: 'не йде', waiting: 'вчитель обирає питання', question: 'йде голосування', results: 'показ результатів' };
const LETTERS = ['A', 'B', 'C', 'D'];

export function Live() {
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
      <h1>Живий тест</h1>
      <section className="panel live-now">
        <div>
          <b>Зараз:</b> {PHASES[s.phase] ?? s.phase}
          {s.teacher && (
            <>
              {' '}
              · веде {s.teacher.emoji} {s.teacher.name}
            </>
          )}{' '}
          · 👥 {s.online} онлайн
        </div>
        {s.phase !== 'idle' && (
          <button className="danger" onClick={() => confirm('Примусово завершити тест для всіх?') && api('/live/end', { method: 'POST' }).then(reload)}>
            Завершити тест
          </button>
        )}
      </section>
      <h2>Історія раундів</h2>
      {data.rounds.length === 0 && <p className="muted">Ще не було жодного раунду.</p>}
      {data.rounds.map((r) => {
        const total = r.counts.reduce((a, b) => a + b, 0);
        return (
          <section key={r.id} className="panel round">
            <div className="muted small">
              {new Date(r.startedAt).toLocaleString('uk')} · {r.teacher} · {total} голосів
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
