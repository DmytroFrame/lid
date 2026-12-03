import { useState } from 'react';

export type Series = { key: string; label: string; color: string };
type Row = { label: string; values: Record<string, number> };

/**
 * Stacked vertical bars with a hover tooltip. One shared y-axis; series colours come from the
 * validated categorical slots (CSS variables), labels stay in text colours.
 */
export function BarChart({ rows, series, height = 180 }: { rows: Row[]; series: Series[]; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...rows.map((r) => series.reduce((s, x) => s + (r.values[x.key] ?? 0), 0)));
  // Whole-number ticks without duplicates (a max of 1 would otherwise give 0, 1, 1).
  const ticks = [...new Set([0, 0.5, 1].map((f) => Math.round(max * f)))];
  return (
    <div className="chart">
      {series.length > 1 && (
        <div className="legend">
          {series.map((s) => (
            <span key={s.key}>
              <i style={{ background: s.color }} /> {s.label}
            </span>
          ))}
        </div>
      )}
      <div className="chart-body" style={{ height }}>
        <div className="y-axis">
          {[...ticks].reverse().map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
        <div className="plot">
          {ticks.map((t) => (
            <div key={t} className="gridline" style={{ bottom: `${(t / max) * 100}%` }} />
          ))}
          {rows.map((r, i) => {
            const total = series.reduce((s, x) => s + (r.values[x.key] ?? 0), 0);
            return (
              <div key={r.label} className="bar-slot" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                <div className="bar-stack" style={{ height: `${(total / max) * 100}%` }}>
                  {series.map((s) =>
                    r.values[s.key] ? (
                      <div key={s.key} className="bar-seg" style={{ flexGrow: r.values[s.key], background: s.color }} />
                    ) : null,
                  )}
                </div>
                {hover === i && (
                  <div className="tooltip">
                    <b>{r.label}</b>
                    {series.map((s) => (
                      <div key={s.key}>
                        <i style={{ background: s.color }} /> {s.label}: <b>{r.values[s.key] ?? 0}</b>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <div className="x-axis">
        {rows.map((r, i) => (
          <span key={r.label}>{i % 2 === 0 || rows.length < 10 ? r.label : ''}</span>
        ))}
      </div>
    </div>
  );
}
