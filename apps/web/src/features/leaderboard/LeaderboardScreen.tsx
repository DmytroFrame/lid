import { useEffect, useState } from 'react';
import { SkeletonRows } from '@/components/ui/Loader';
import { LEADERBOARD_MIN_ANSWERS } from '@lid/shared/constants';
import { localDay } from '@lid/shared/dates';
import { Avatar } from '@/components/profile/Avatar';
import { api, type LeaderRow } from '@lid/core/api';
import { useStore } from '@lid/core/store';
import { flush } from '@lid/core/sync';
import { fmt, useT } from '@/i18n';

type Data = Awaited<ReturnType<typeof api.leaderboard>>;
const MEDALS = ['🥇', '🥈', '🥉'];

export function Leaderboard() {
  const t = useT();
  const me = useStore((s) => s.activeId);
  const [period, setPeriod] = useState<'week' | 'all'>('week');
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    setError(false);
    setData(null); // show the skeleton instead of the previous period's list
    // Upload queued answers first so the user sees their own up-to-date position.
    flush()
      .then(() => api.leaderboard(period, localDay(), me ?? undefined))
      .then(
        (d) => alive && setData(d),
        () => alive && setError(true),
      );
    return () => {
      alive = false;
    };
  }, [period, me]);

  const meInTop = data?.top.some((r) => r.id === me);
  return (
    <div className="screen leaderboard">
      <h2>🏆 {t.leaderboard}</h2>
      <div className="segmented">
        <button className={period === 'week' ? 'on' : ''} onClick={() => setPeriod('week')}>
          {t.week}
        </button>
        <button className={period === 'all' ? 'on' : ''} onClick={() => setPeriod('all')}>
          {t.allTime}
        </button>
      </div>
      <p className="muted small">{fmt(t.leaderboardRule, { n: LEADERBOARD_MIN_ANSWERS })}</p>

      {error && <p className="muted center">{t.offline}</p>}
      {!data && !error && <SkeletonRows count={8} />}
      {data && (
        <ol className="lb-list">
          {data.top.map((r, i) => (
            <Row key={r.id} row={r} rank={i + 1} isMe={r.id === me} />
          ))}
        </ol>
      )}
      {data?.me && !meInTop && (
        <div className="lb-me">
          {data.me.rank ? (
            <Row row={data.me} rank={data.me.rank} isMe />
          ) : (
            <p className="muted small center">{fmt(t.needMore, { n: data.min - data.me.total })}</p>
          )}
        </div>
      )}
      {data && !data.me && <p className="muted small center">{fmt(t.needMore, { n: data.min })}</p>}
    </div>
  );
}

function Row({ row, rank, isMe }: { row: LeaderRow; rank: number; isMe: boolean }) {
  const t = useT();
  return (
    <li className={`lb-row ${isMe ? 'me' : ''}`}>
      <span className="lb-rank">{MEDALS[rank - 1] ?? rank}</span>
      <Avatar emoji={row.emoji} color={row.color} size={40} />
      <span className="lb-name">
        <b>
          {row.name}
          {isMe && <span className="you"> · {t.you}</span>}
        </b>
        <small className="muted">
          {row.total} {t.answered.toLowerCase()} {row.streak > 0 && `· 🔥${row.streak}`}
        </small>
      </span>
      <span className="lb-score">
        <b>{(100 - row.per100).toFixed(1)}%</b>
        <small>{t.accuracy}</small>
      </span>
    </li>
  );
}
