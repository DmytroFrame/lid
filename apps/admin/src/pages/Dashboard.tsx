import { BarChart } from '../BarChart';
import { pct } from '../api';
import { useData } from '../useData';

type Overview = {
  users: { users: number; teachers: number; banned: number; active1: number; active7: number };
  answers: { answers: number; translated: number; correct: number };
  perDay: { day: string; n: number; translated: number }[];
  ai: { day: string; n: number }[];
  cacheKinds: { kind: string; n: number }[];
  liveRounds: number;
};

const KINDS: Record<string, string> = { w3: 'Переклади слів', q: 'Переклади питань', h: 'Підказки', w2: 'Старі переклади слів', w: 'Старі переклади слів' };

function lastDays(n: number) {
  return Array.from({ length: n }, (_, i) => new Date(Date.now() - (n - 1 - i) * 86_400_000).toISOString().slice(0, 10));
}

export function Dashboard() {
  const { data, error } = useData<Overview>('/overview');
  if (error) return <p className="error">{error}</p>;
  if (!data) return <div className="spinner" />;
  const days = lastDays(14);
  const perDay = new Map(data.perDay.map((d) => [d.day, d]));
  const ai = new Map(data.ai.map((d) => [d.day, d.n]));
  const { users: u, answers: a } = data;
  return (
    <div>
      <h1>Огляд</h1>
      <div className="tiles">
        <Tile label="Учасників" value={u.users} sub={`${u.teachers} вчителів · ${u.banned} заблоковано`} />
        <Tile label="Активні за 24 год" value={u.active1} sub={`${u.active7} за 7 днів`} />
        <Tile label="Відповідей" value={a.answers} sub={`${pct(a.correct, a.answers)} правильних`} />
        <Tile label="З перекладом" value={pct(a.translated, a.answers)} sub={`${a.translated} відповідей`} />
        <Tile label="Раундів живого тесту" value={data.liveRounds} />
      </div>
      <section className="panel">
        <h2>Відповіді за 14 днів</h2>
        <BarChart
          rows={days.map((d) => ({
            label: d.slice(5),
            values: { plain: (perDay.get(d)?.n ?? 0) - (perDay.get(d)?.translated ?? 0), tr: perDay.get(d)?.translated ?? 0 },
          }))}
          series={[
            { key: 'plain', label: 'Без перекладу', color: 'var(--series-1)' },
            { key: 'tr', label: 'З перекладом', color: 'var(--series-2)' },
          ]}
        />
      </section>
      <div className="two-col">
        <section className="panel">
          <h2>Генерації AI за день</h2>
          <BarChart rows={days.map((d) => ({ label: d.slice(5), values: { n: ai.get(d) ?? 0 } }))} series={[{ key: 'n', label: 'Генерацій', color: 'var(--series-1)' }]} height={140} />
        </section>
        <section className="panel">
          <h2>AI-кеш</h2>
          {data.cacheKinds.length === 0 && <p className="muted">Поки порожній — переклади ще не генерувалися.</p>}
          <div className="table-wrap">
            <table>
              <tbody>
                {data.cacheKinds.map((k) => (
                  <tr key={k.kind}>
                    <td>{KINDS[k.kind] ?? k.kind}</td>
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
