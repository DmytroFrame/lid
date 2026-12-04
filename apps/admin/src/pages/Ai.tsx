import { useState } from 'react';
import { api } from '../api';
import { locale, useT } from '../i18n';
import { useData } from '../useData';

type AiData = { usage: { day: string; n: number }[]; entries: { key: string; result: unknown; createdAt: number }[] };
const PREFIXES = [
  ['', 'all'],
  ['w3|', 'kindWords'],
  ['q|', 'kindQuestions'],
  ['h|', 'kindHints'],
] as const;

export function Ai() {
  const t = useT();
  const [prefix, setPrefix] = useState('');
  const { data, error, reload } = useData<AiData>(`/ai?prefix=${encodeURIComponent(prefix)}`);
  if (error) return <p className="error">{error}</p>;
  return (
    <div>
      <h1>{t.aiTitle}</h1>
      <p className="muted">{t.aiHint}</p>
      <div className="chips">
        {PREFIXES.map(([p, label]) => (
          <button key={p} className={prefix === p ? 'active' : ''} onClick={() => setPrefix(p)}>
            {t[label]}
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
                <th>{t.colKey}</th>
                <th>{t.colResult}</th>
                <th>{t.colCreatedAt}</th>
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
                  <td>{new Date(e.createdAt).toLocaleString(locale())}</td>
                  <td>
                    <button
                      className="danger small"
                      onClick={() => api('/ai/cache', { method: 'DELETE', body: JSON.stringify({ key: e.key }) }).then(reload)}
                    >
                      {t.delete}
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
