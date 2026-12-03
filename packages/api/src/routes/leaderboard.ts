import { and, count, desc, eq, gt, gte, lt, or, sql, type SQL } from 'drizzle-orm';
import type { Context } from 'hono';
import { Hono } from 'hono';
import { LEADERBOARD_MIN_ANSWERS } from '@lid/shared/constants';
import { isoWeek, liveStreak } from '@lid/shared/dates';
import { users, weekly } from '../db/schema';
import type { AppEnv } from '../env';
import { clientDay } from '../lib/time';
import { leaderboardQuery, validate } from '../validation';

const TOP_N = 50;
const CACHE_SECONDS = 30;
/** Per-isolate copy of the top lists: free, and catches most requests once traffic grows. */
const memo = new Map<string, { at: number; rows: Row[] }>();
const MIN = LEADERBOARD_MIN_ANSWERS;

type Row = { id: string; name: string; emoji: string; color: number; streak: number; streakDay: string | null; total: number; wrong: number };

/** The two leaderboards differ only in where total/wrong come from. */
function source(c: Context<AppEnv>, period: 'week' | 'all', week: string) {
  const db = c.var.db;
  const total = period === 'week' ? weekly.total : users.total;
  const wrong = period === 'week' ? weekly.wrong : users.wrong;
  const ratio = sql<number>`cast(${wrong} as real) / ${total}`;
  const fields = { id: users.id, name: users.name, emoji: users.emoji, color: users.color, streak: users.streak, streakDay: users.streakDay, total, wrong };
  // Banned users keep learning but never appear in (or count towards) the ranking.
  const visible = eq(users.banned, false);
  const select = (where: SQL | undefined) =>
    period === 'week'
      ? db.select(fields).from(weekly).innerJoin(users, eq(users.id, weekly.userId)).where(and(eq(weekly.week, week), visible, where))
      : db.select(fields).from(users).where(and(visible, where));
  const countWhere = (where: SQL | undefined) =>
    period === 'week'
      ? db.select({ n: count() }).from(weekly).innerJoin(users, eq(users.id, weekly.userId)).where(and(eq(weekly.week, week), visible, where))
      : db.select({ n: count() }).from(users).where(and(visible, where));
  return { total, ratio, select, countWhere };
}

function shape(r: Row, today: string) {
  return {
    id: r.id,
    name: r.name,
    emoji: r.emoji,
    color: r.color,
    total: r.total,
    wrong: r.wrong,
    per100: Math.round((r.wrong / r.total) * 1000) / 10,
    streak: liveStreak(r.streak, r.streakDay, today),
  };
}

export const leaderboardRoutes = new Hono<AppEnv>().get('/leaderboard', validate('query', leaderboardQuery), async (c) => {
  const { period, day, me } = c.req.valid('query');
  const today = clientDay(day);
  const week = isoWeek(today);
  const src = source(c, period, week);

  // The top list is the same for everyone: cache it at the edge for a short time.
  const cache = (caches as unknown as { default: Cache }).default;
  const cacheKey = new Request(`https://cache.internal/leaderboard/${period}/${week}`);
  const memoKey = `${period}/${week}`;
  const memoHit = memo.get(memoKey);
  let top = memoHit && Date.now() - memoHit.at < CACHE_SECONDS * 1000 ? memoHit.rows : null;
  top ??= (await cache.match(cacheKey).then((r) => r?.json<Row[]>())) ?? null;
  if (!top) {
    top = await src.select(gte(src.total, MIN)).orderBy(src.ratio, desc(src.total)).limit(TOP_N).all();
    c.executionCtx.waitUntil(
      cache.put(cacheKey, new Response(JSON.stringify(top), { headers: { 'Cache-Control': `max-age=${CACHE_SECONDS}` } })),
    );
  }
  memo.set(memoKey, { at: memoHit?.rows === top ? memoHit.at : Date.now(), rows: top });

  // The caller's own rank, even when outside the top or below the minimum.
  let mine: (ReturnType<typeof shape> & { rank: number | null }) | null = null;
  if (me) {
    const row = await src.select(eq(users.id, me)).get();
    if (row) {
      let rank: number | null = null;
      const inTop = top.findIndex((r) => r.id === row.id);
      // In the (cached) top list the rank is known; only users below it need the counting query.
      if (inTop >= 0) rank = inTop + 1;
      else if (row.total >= MIN) {
        const r = row.wrong / row.total;
        const better = await src
          .countWhere(and(gte(src.total, MIN), or(lt(src.ratio, r), and(eq(src.ratio, r), gt(src.total, row.total)))))
          .get();
        rank = (better?.n ?? 0) + 1;
      }
      mine = { ...shape(row, today), rank };
    }
  }

  return c.json({ period, min: MIN, top: top.map((r) => shape(r, today)), me: mine });
});
