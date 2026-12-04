import { BarChart } from '../BarChart';
import { pct } from '../api';
import { fmt, locale, useT } from '../i18n';
import { useData } from '../useData';

type Overview = {
  users: { users: number; teachers: number; banned: number; active1: number; active7: number };
  answers: { answers: number; translated: number; correct: number };
  perDay: { day: string; n: number; translated: number }[];
  ai: { day: string; n: number }[];
  cacheKinds: { kind: string; n: number }[];
  liveRounds: number;
};

const KINDS = { w3: 'kindWords', q: 'kindQuestions', h: 'kindHints', w2: 'kindOldWords', w: 'kindOldWords' } as const;

function lastDays(n: number) {
  return Array.from({ length: n }, (_, i) => new Date(Date.now() - (n - 1 - i) * 86_400_000).toISOString().slice(0, 10));
}

export function Dashboard() {
  const t = useT();
  const { data, error } = useData<Overview>('/overview');
  if (error) return <p className="error">{error}</p>;
  if (!data) return <div className="spinner" />;
  const days = lastDays(14);
  const perDay = new Map(data.perDay.map((d) => [d.day, d]));
  const ai = new Map(data.ai.map((d) => [d.day, d.n]));
  const { users: u, answers: a } = data;
  return (
    <div>
      <h1>{t.navDashboard}</h1>
      <div className="tiles">
        <Tile label={t.members} value={u.users} sub={fmt(t.membersSub, { teachers: u.teachers, banned: u.banned })} />
        <Tile label={t.active24h} value={u.active1} sub={fmt(t.active7d, { n: u.active7 })} />
        <Tile label={t.answers} value={a.answers} sub={fmt(t.correctShare, { p: pct(a.correct, a.answers) })} />
        <Tile label={t.withTranslation} value={pct(a.translated, a.answers)} sub={fmt(t.answersN, { n: a.translated })} />
        <Tile label={t.liveRounds} value={data.liveRounds} />
      </div>
      <section className="panel">
        <h2>{t.answers14d}</h2>
        <BarChart
          rows={days.map((d) => ({
            label: new Date(d).toLocaleDateString(locale(), { day: 'numeric', month: 'numeric' }),
            values: { plain: (perDay.get(d)?.n ?? 0) - (perDay.get(d)?.translated ?? 0), tr: perDay.get(d)?.translated ?? 0 },
          }))}
          series={[
            { key: 'plain', label: t.noTranslation, color: 'var(--series-1)' },
            { key: 'tr', label: t.withTranslation, color: 'var(--series-2)' },
          ]}
        />
      </section>
      <div className="two-col">
        <section className="panel">
          <h2>{t.aiPerDay}</h2>
          <BarChart
            rows={days.map((d) => ({ label: new Date(d).toLocaleDateString(locale(), { day: 'numeric', month: 'numeric' }), values: { n: ai.get(d) ?? 0 } }))}
            series={[{ key: 'n', label: t.generations, color: 'var(--series-1)' }]}
            height={140}
          />
        </section>
        <section className="panel">
          <h2>{t.aiCache}</h2>
          {data.cacheKinds.length === 0 && <p className="muted">{t.aiCacheEmpty}</p>}
          <div className="table-wrap">
            <table>
              <tbody>
                {data.cacheKinds.map((k) => (
                  <tr key={k.kind}>
                    <td>{k.kind in KINDS ? t[KINDS[k.kind as keyof typeof KINDS]] : k.kind}</td>
                    <td className="num">{k.n}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

function Tile({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="tile">
      <span className="tile-label">{label}</span>
      <b className="tile-value">{value}</b>
      {sub && <span className="tile-sub">{sub}</span>}
    </div>
  );
}
