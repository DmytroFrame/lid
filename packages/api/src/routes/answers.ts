import { and, count, eq, inArray, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { Hono } from 'hono';
import { DAILY_ANSWER_CAP, DAILY_GOAL } from '@lid/shared/constants';
import { addDays, isoWeek } from '@lid/shared/dates';
import { answers, users, weekly } from '../db/schema';
import type { AppEnv } from '../env';
import { SOLUTIONS } from '../lib/catalog';
import { inDayWindow, publicUser, serverDay } from '../lib/time';
import { auth } from '../middleware/auth';
import { answersBody, validate } from '../validation';

export const answersRoutes = new Hono<AppEnv>().post('/answers', auth, validate('json', answersBody), async (c) => {
  const { db, user } = c.var;
  const now = Date.now();
  const ids = new Set<string>();
  const list = c.req
    .valid('json')
    .answers.filter((a) => inDayWindow(a.day))
    // A duplicate id inside one batch would violate the primary key and fail the batch on every retry.
    .filter((a) => !ids.has(a.id) && !!ids.add(a.id))
    .map((a) => ({ ...a, ts: Math.min(Math.floor(a.ts), now) }))
    .sort((a, b) => a.ts - b.ts);
  if (!list.length) return c.json({ accepted: 0, user: publicUser(user, serverDay()) });

  const days = [...new Set(list.map((a) => a.day))];
  const qids = [...new Set(list.map((a) => a.qid))];
  const [existing, perDay, attempted] = await db.batch([
    db
      .select({ id: answers.id })
      .from(answers)
      .where(and(eq(answers.userId, user.id), inArray(answers.id, [...ids]))),
    db
      .select({ day: answers.day, n: count() })
      .from(answers)
      .where(and(eq(answers.userId, user.id), inArray(answers.day, days)))
      .groupBy(answers.day),
    db
      .selectDistinct({ day: answers.day, qid: answers.qid })
      .from(answers)
      .where(and(eq(answers.userId, user.id), eq(answers.counted, true), inArray(answers.day, days), inArray(answers.qid, qids))),
  ]);
  const seen = new Set(existing.map((r) => r.id));
  const dayCount = new Map(perDay.map((r) => [r.day, r.n]));
  const tried = new Set(attempted.map((r) => `${r.day}|${r.qid}`));

  const rows: (typeof answers.$inferInsert)[] = [];
  const weeks = new Map<string, { total: number; wrong: number }>();
  const u = { ...user };
  let addTotal = 0;
  let addWrong = 0;
  for (const a of list) {
    if (seen.has(a.id)) continue;
    const n = dayCount.get(a.day) ?? 0;
    if (n >= DAILY_ANSWER_CAP) continue;
    dayCount.set(a.day, n + 1);

    const correct = SOLUTIONS.get(a.qid) === a.choice;
    // Only the first attempt per question per day counts for the leaderboard, so retrying right after
    // seeing the answer can't farm a perfect error rate.
    const counted = !tried.has(`${a.day}|${a.qid}`);
    tried.add(`${a.day}|${a.qid}`);
    if (counted) {
      addTotal++;
      if (!correct) addWrong++;
      const w = weeks.get(isoWeek(a.day)) ?? { total: 0, wrong: 0 };
      w.total++;
      if (!correct) w.wrong++;
      weeks.set(isoWeek(a.day), w);
    }

    // Answers from days before the user's current day (late offline sync) count for stats but not the streak.
    if (!u.today || a.day > u.today) {
      u.today = a.day;
      u.todayCount = 0;
    }
    if (a.day === u.today) {
      u.todayCount++;
      if (u.todayCount === DAILY_GOAL && u.streakDay !== a.day) {
        u.streak = u.streakDay === addDays(a.day, -1) ? u.streak + 1 : 1;
        u.streakDay = a.day;
        u.bestStreak = Math.max(u.bestStreak, u.streak);
      }
    }
    rows.push({ id: a.id, userId: user.id, qid: a.qid, correct, day: a.day, ts: a.ts, counted, translated: a.tr === true });
  }
  if (!rows.length) return c.json({ accepted: 0, user: publicUser(user, list[list.length - 1].day) });

  const stmts: BatchItem<'sqlite'>[] = [
    // No OR IGNORE: if a parallel request already stored one of these ids, the whole batch rolls back
    // and the client's retry is deduplicated above. One statement per row: D1 allows 100 bound parameters.
    ...rows.map((r) => db.insert(answers).values(r)),
    ...[...weeks].map(([week, w]) =>
      db
        .insert(weekly)
        .values({ userId: user.id, week, ...w })
        .onConflictDoUpdate({
          target: [weekly.userId, weekly.week],
          set: { total: sql`${weekly.total} + excluded.total`, wrong: sql`${weekly.wrong} + excluded.wrong` },
        }),
    ),
    // Relative increments, so concurrent uploads (two devices, two tabs) can't overwrite each other.
    db
      .update(users)
      .set({
        total: sql`${users.total} + ${addTotal}`,
        wrong: sql`${users.wrong} + ${addWrong}`,
        streak: u.streak,
        bestStreak: sql`max(${users.bestStreak}, ${u.bestStreak})`,
        streakDay: u.streakDay,
        today: u.today,
        todayCount: u.todayCount,
        lastActive: now,
      })
      .where(eq(users.id, user.id)),
  ];
  await db.batch(stmts as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]);

  u.total += addTotal;
  u.wrong += addWrong;
  return c.json({ accepted: rows.length, user: publicUser(u, list[list.length - 1].day) });
});
