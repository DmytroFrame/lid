import { useState } from 'react';
import { api } from '../api';
import { useData } from '../useData';

type AiData = { usage: { day: string; n: number }[]; entries: { key: string; result: unknown; createdAt: number }[] };
const PREFIXES = [
  ['', 'Усі'],
  ['w3|', 'Переклади слів'],
  ['q|', 'Переклади питань'],
  ['h|', 'Підказки'],
] as const;

export function Ai() {
  const [prefix, setPrefix] = useState('');
  const { data, error, reload } = useData<AiData>(`/ai?prefix=${encodeURIComponent(prefix)}`);
  if (error) return <p className="error">{error}</p>;
  return (
    <div>
      <h1>AI та кеш</h1>
      <p className="muted">
        Кожен переклад і підказка генеруються один раз і далі беруться з кешу. Якщо результат поганий, видаліть запис — наступний запит згенерує
        новий.
      </p>
      <div className="chips">
        {PREFIXES.map(([p, label]) => (
          <button key={p} className={prefix === p ? 'active' : ''} onClick={() => setPrefix(p)}>
            {label}
          </button>
        ))}
      </div>
      {!data ? (
        <div className="spinner" />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Ключ</th>
                <th>Результат</th>
                <th>Створено</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.entries.map((e) => (
                <tr key={e.key}>
                  <td>
                    <code>{e.key}</code>
                  </td>
                  <td className="json">{JSON.stringify(e.result)}</td>
                  <td>{new Date(e.createdAt).toLocaleString('uk')}</td>
                  <td>
                    <button
                      className="danger small"
                      onClick={() => api('/ai/cache', { method: 'DELETE', body: JSON.stringify({ key: e.key }) }).then(reload)}
                    >
                      Видалити
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
