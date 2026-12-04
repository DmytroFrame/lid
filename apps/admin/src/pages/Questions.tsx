import { useMemo, useState } from 'react';
import { pct } from '../api';
import { fmt, useT } from '../i18n';
import { useData } from '../useData';

type Q = { qid: string; n: number; wrong: number; translated: number; users: number; text: string };
type Key = 'qid' | 'n' | 'errors' | 'translation' | 'users';

export function Questions() {
  const t = useT();
  const { data, error } = useData<Q[]>('/questions');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<{ key: Key; desc: boolean }>({ key: 'errors', desc: true });
  const rows = useMemo(() => {
    const v = (x: Q): number | string =>
      sort.key === 'errors' ? x.wrong / x.n : sort.key === 'translation' ? x.translated / x.n : sort.key === 'qid' ? Number(x.qid) || 9999 : x[sort.key];
    return (data ?? [])
      .filter((x) => !q || x.text.toLowerCase().includes(q.toLowerCase()) || x.qid === q)
      .sort((a, b) => ((v(a) < v(b) ? -1 : v(a) > v(b) ? 1 : 0) * (sort.desc ? -1 : 1)));
  }, [data, q, sort]);
  if (error) return <p className="error">{error}</p>;
  if (!data) return <div className="spinner" />;
  const th = (key: Key, label: string) => (
    <th className="num" onClick={() => setSort((s) => ({ key, desc: s.key === key ? !s.desc : true }))}>
      {label} {sort.key === key ? (sort.desc ? '↓' : '↑') : ''}
    </th>
  );
  return (
    <div>
      <h1>{fmt(t.questionsTitle, { n: data.length })}</h1>
      <p className="muted">{t.questionsHint}</p>
      <input className="search" placeholder={t.search} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              {th('qid', '#')}
              <th>{t.colQuestion}</th>
              {th('n', t.colAttempts)}
              {th('users', t.colMembers)}
              {th('errors', t.colErrors)}
              {th('translation', t.colTranslated)}
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.qid}>
                <td className="num">{x.qid}</td>
                <td>{x.text}</td>
                <td className="num">{x.n}</td>
                <td className="num">{x.users}</td>
                <td className="num">
                  <span className="meter">
                    <span style={{ width: pct(x.wrong, x.n) }} />
                  </span>
                  {pct(x.wrong, x.n)}
                </td>
                <td className="num">{pct(x.translated, x.n)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
