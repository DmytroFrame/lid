import { and, count, countDistinct, desc, eq, gte, inArray, like, sql, type AnyColumn, type SQL } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import * as schema from '../db/schema';
import { aiCache, aiUsage, answers, cards, exams, liveRounds, pushLog, pushSubs, users, vocab, weekly } from '../db/schema';
import { getQuestion, SOLUTIONS } from '../lib/catalog';
import { hit } from '../middleware/rate-limit';
import { color, emoji, name, validate } from '../validation';
import { issueToken, passwordMatches, requireAdmin } from './auth';
import type { AdminEnv } from './env';

const DAY = 86_400_000;
/**
 * SUM() over zero rows is NULL in SQL; the panel wants 0. Callers alias every aggregate: D1 merges
 * result columns with identical SQL text (e.g. two comparisons differing only in a bound parameter).
 */
const total = (expr: SQL | AnyColumn) => sql<number>`coalesce(sum(${expr}), 0)`.mapWith(Number);
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

const userPatch = z.object({
  name: name.optional(),
  emoji: emoji.optional(),
  color: color.optional(),
  role: z.enum(['student', 'teacher']).optional(),
  banned: z.boolean().optional(),
});

const broadcastBody = z.object({
  title: z.string().trim().min(1).max(80),
  body: z.string().trim().min(1).max(300),
  audience: z.union([z.enum(['all', 'students', 'teachers']), z.array(z.string().min(1).max(40)).min(1).max(200)]),
});

/**
 * Admin API (separate Pages project "lid-dframe-admin", same D1 database). Everything except /login
 * requires a session token signed with the admin password.
 */
export const adminApp = new Hono<AdminEnv>()
  .basePath('/api')
  .use(bodyLimit({ maxSize: 16 * 1024, onError: (c) => c.json({ error: 'payload too large' }, 413) }))
  .use(async (c, next) => {
    c.set('db', drizzle(c.env.DB, { schema }));
    await next();
    c.header('Cache-Control', 'no-store');
    c.header('X-Robots-Tag', 'noindex');
  })

  // 5 attempts per 15 minutes per IP: a long random password is then out of reach for guessing.
  .post('/login', validate('json', z.object({ password: z.string().max(200) })), async (c) => {
    if (!(await hit(c, 'admin-login', 5, 900))) return c.json({ error: 'too many attempts' }, 429);
    const password = c.env.ADMIN_PASSWORD;
    if (!password || password.length < 12) return c.json({ error: 'admin password not configured' }, 503);
    if (!(await passwordMatches(c.req.valid('json').password, password))) return c.json({ error: 'wrong password' }, 401);
    return c.json({ token: await issueToken(password) });
  })

  .use('*', requireAdmin)

  .get('/overview', async (c) => {
    const db = c.var.db;
    const now = Date.now();
    const since14 = isoDay(now - 13 * DAY);
    const [userTotals, answerTotals, perDay, ai, cacheKinds, rounds] = await db.batch([
      db
        .select({
          users: count(),
          teachers: total(sql<number>`${users.role} = 'teacher'`).as('teachers'),
          banned: total(users.banned).as('banned'),
          active1: total(sql<number>`${users.lastActive} > ${now - DAY}`).as('active1'),
          active7: total(sql<number>`${users.lastActive} > ${now - 7 * DAY}`).as('active7'),
        })
        .from(users),
      db
        .select({ answers: count(), translated: total(answers.translated), correct: total(answers.correct) })
        .from(answers),
      db
        .select({ day: answers.day, n: count(), translated: total(answers.translated) })
        .from(answers)
        .where(gte(answers.day, since14))
        .groupBy(answers.day)
        .orderBy(answers.day),
      db.select().from(aiUsage).where(gte(aiUsage.day, since14)).orderBy(aiUsage.day),
      db
        .select({ kind: sql<string>`substr(${aiCache.key}, 1, instr(${aiCache.key}, '|') - 1)`, n: count() })
        .from(aiCache)
        .groupBy(sql`1`),
      db.select({ n: count() }).from(liveRounds),
    ]);
    return c.json({ users: userTotals[0], answers: answerTotals[0], perDay, ai, cacheKinds, liveRounds: rounds[0].n });
  })

  .get('/users', async (c) => {
    const db = c.var.db;
    const [list, stats] = await db.batch([
      db
        .select({
          id: users.id,
          name: users.name,
          emoji: users.emoji,
          color: users.color,
          role: users.role,
          banned: users.banned,
          total: users.total,
          wrong: users.wrong,
          streak: users.streak,
          bestStreak: users.bestStreak,
          createdAt: users.createdAt,
          lastActive: users.lastActive,
        })
        .from(users),
      db
        .select({ userId: answers.userId, answers: count(), translated: total(answers.translated) })
        .from(answers)
        .groupBy(answers.userId),
    ]);
    const byUser = new Map(stats.map((s) => [s.userId, s]));
    return c.json(
      list.map((u) => ({ ...u, answersAll: byUser.get(u.id)?.answers ?? 0, translated: byUser.get(u.id)?.translated ?? 0 })),
    );
  })

  .get('/users/:id', async (c) => {
    const db = c.var.db;
    const id = c.req.param('id');
    const [user, perQuestion, examRows, vocabCount, cardCount] = await db.batch([
      db.select().from(users).where(eq(users.id, id)),
      db
        .select({
          qid: answers.qid,
          n: count(),
          wrong: total(sql<number>`1 - ${answers.correct}`).as('wrong'),
          translated: total(answers.translated).as('translated'),
        })
        .from(answers)
        .where(eq(answers.userId, id))
        .groupBy(answers.qid),
      db.select().from(exams).where(eq(exams.userId, id)).orderBy(desc(exams.ts)).limit(20),
      db.select({ n: count() }).from(vocab).where(and(eq(vocab.userId, id), eq(vocab.deleted, false))),
      db.select({ n: count() }).from(cards).where(eq(cards.userId, id)),
    ]);
    if (!user[0]) return c.json({ error: 'not found' }, 404);
    const { tokenHash: _, ...profile } = user[0];
    const weakest = perQuestion
      .filter((q) => q.wrong > 0)
      .sort((a, b) => b.wrong / b.n - a.wrong / a.n || b.wrong - a.wrong)
      .slice(0, 15)
      .map((q) => ({ ...q, text: getQuestion(q.qid).de.q }));
    return c.json({ profile, weakest, questionsSeen: perQuestion.length, exams: examRows, vocab: vocabCount[0].n, cards: cardCount[0].n });
  })

  .patch('/users/:id', validate('json', userPatch), async (c) => {
    const patch = c.req.valid('json');
    if (!Object.keys(patch).length) return c.json({ ok: true });
    const res = await c.var.db.update(users).set(patch).where(eq(users.id, c.req.param('id'))).run();
    return res.meta.changes ? c.json({ ok: true }) : c.json({ error: 'not found' }, 404);
  })

  /** Clears leaderboard counters and streak; learning history (answers, cards, dictionary) stays. */
  .post('/users/:id/reset', async (c) => {
    const db = c.var.db;
    const id = c.req.param('id');
    await db.batch([
      db.update(users).set({ total: 0, wrong: 0, streak: 0, bestStreak: 0, streakDay: null }).where(eq(users.id, id)),
      db.delete(weekly).where(eq(weekly.userId, id)),
      db.update(answers).set({ counted: false }).where(eq(answers.userId, id)),
    ]);
    return c.json({ ok: true });
  })

  .delete('/users/:id', async (c) => {
    const db = c.var.db;
    const id = c.req.param('id');
    await db.batch([
      db.delete(answers).where(eq(answers.userId, id)),
      db.delete(weekly).where(eq(weekly.userId, id)),
      db.delete(exams).where(eq(exams.userId, id)),
      db.delete(cards).where(eq(cards.userId, id)),
      db.delete(vocab).where(eq(vocab.userId, id)),
      db.delete(pushSubs).where(eq(pushSubs.userId, id)),
      db.delete(users).where(eq(users.id, id)),
    ]);
    return c.json({ ok: true });
  })

  /** Per-question difficulty and translation usage across all users. */
  .get('/questions', async (c) => {
    const rows = await c.var.db
      .select({
        qid: answers.qid,
        n: count(),
        wrong: total(sql<number>`1 - ${answers.correct}`).as('wrong'),
        translated: total(answers.translated).as('translated'),
        users: sql<number>`count(distinct ${answers.userId})`,
      })
      .from(answers)
      .groupBy(answers.qid);
    return c.json(rows.filter((r) => SOLUTIONS.has(r.qid)).map((r) => ({ ...r, text: getQuestion(r.qid).de.q })));
  })

  .get('/live', async (c) => {
    const db = c.var.db;
    const room = c.env.LIVE.get(c.env.LIVE.idFromName('global'));
    const [state, rounds, names] = await Promise.all([
      room.fetch('https://live/admin/state').then((r) => r.json()),
      db.select().from(liveRounds).orderBy(desc(liveRounds.startedAt)).limit(100),
      db.select({ id: users.id, name: users.name, emoji: users.emoji }).from(users),
    ]);
    const who = new Map(names.map((n) => [n.id, n]));
    return c.json({
      state,
      rounds: rounds.map((r) => {
        const counts = [0, 0, 0, 0];
        for (const v of Object.values(r.votes)) counts[v]++;
        return {
          ...r,
          text: SOLUTIONS.has(r.qid) ? getQuestion(r.qid).de.q : r.qid,
          correct: SOLUTIONS.get(r.qid),
          counts,
          teacher: who.get(r.teacherId)?.name ?? '?',
          voters: Object.entries(r.votes).map(([id, choice]) => ({ id, choice, name: who.get(id)?.name ?? '?', emoji: who.get(id)?.emoji ?? '' })),
        };
      }),
    });
  })

  .post('/live/end', async (c) => {
    const room = c.env.LIVE.get(c.env.LIVE.idFromName('global'));
    await room.fetch('https://live/admin/end', { method: 'POST' });
    return c.json({ ok: true });
  })

  .get('/ai', async (c) => {
    const db = c.var.db;
    const prefix = c.req.query('prefix') ?? '';
    const [usage, entries] = await db.batch([
      db.select().from(aiUsage).orderBy(desc(aiUsage.day)).limit(30),
      db
        .select({ key: aiCache.key, result: aiCache.result, createdAt: aiCache.createdAt })
        .from(aiCache)
        .where(prefix ? like(aiCache.key, `${prefix.replace(/[%_]/g, '')}%`) : undefined)
        .orderBy(desc(aiCache.createdAt))
        .limit(200),
    ]);
    return c.json({ usage, entries });
  })

  /** Removes cached AI results so they are generated again (e.g. a bad translation). */
  .delete('/ai/cache', validate('json', z.object({ key: z.string().min(1).max(300) })), async (c) => {
    const res = await c.var.db.delete(aiCache).where(eq(aiCache.key, c.req.valid('json').key)).run();
    return c.json({ deleted: res.meta.changes });
  })

  /** Who can be reached and what was sent recently. */
  .get('/push', async (c) => {
    const db = c.var.db;
    const [[stats], log] = await db.batch([
      db
        .select({
          devices: count().as('devices'),
          users: countDistinct(pushSubs.userId).as('users'),
          daily: total(sql`${pushSubs.remindAt} is not null`).as('daily'),
          streak: total(pushSubs.streakAlerts).as('streak'),
          live: total(pushSubs.liveAlerts).as('live'),
          web: total(sql`${pushSubs.kind} = 'web'`).as('web'),
          android: total(sql`${pushSubs.kind} = 'fcm' and ${pushSubs.platform} = 'android'`).as('android'),
          ios: total(sql`${pushSubs.kind} = 'fcm' and ${pushSubs.platform} = 'ios'`).as('ios'),
        })
        .from(pushSubs),
      db.select().from(pushLog).orderBy(desc(pushLog.ts)).limit(50),
    ]);
    return c.json({ stats, log });
  })

  /** Sends a message to every subscribed device of the chosen audience (queued in the live worker). */
  .post('/push/broadcast', validate('json', broadcastBody), async (c) => {
    const db = c.var.db;
    const { title, body, audience } = c.req.valid('json');
    const who =
      audience === 'all'
        ? undefined
        : audience === 'students' || audience === 'teachers'
          ? eq(users.role, audience === 'students' ? 'student' : 'teacher')
          : inArray(users.id, audience);
    const subs = await db
      .select({ id: pushSubs.id })
      .from(pushSubs)
      .innerJoin(users, eq(users.id, pushSubs.userId))
      .where(and(eq(users.banned, false), who))
      .all();
    const logId = crypto.randomUUID();
    await db
      .insert(pushLog)
      .values({ id: logId, ts: Date.now(), kind: 'broadcast', title, body, audience: Array.isArray(audience) ? `users:${audience.length}` : audience, queued: subs.length })
      .run();
    if (subs.length) {
      const room = c.env.LIVE.get(c.env.LIVE.idFromName('global'));
      const res = await room.fetch('https://live/admin/push', {
        method: 'POST',
        body: JSON.stringify({ ids: subs.map((s) => s.id), logId, payload: { title, body, tag: `broadcast-${logId.slice(0, 8)}`, url: '/' } }),
      });
      if (!res.ok) return c.json({ error: 'push not configured' }, 503);
    }
    return c.json({ queued: subs.length });
  })

  .notFound((c) => c.json({ error: 'not found' }, 404))
  .onError((e, c) => {
    console.error('admin error', e);
    return c.json({ error: 'internal error' }, 500);
  });
