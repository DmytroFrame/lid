import { and, count, desc, eq, lte, notInArray, sql, sum } from 'drizzle-orm';
import { Hono } from 'hono';
import { VOCAB_MAX } from '@lid/shared/constants';
import { answers, cards, exams, vocab } from '../db/schema';
import type { AppEnv } from '../env';
import { SOLUTIONS } from '../lib/catalog';
import { auth } from '../middleware/auth';
import { cardsBody, examBody, validate, vocabBody } from '../validation';

const EXAMS_KEPT = 100;
const DAY_MS = 86_400_000;

export const progressRoutes = new Hono<AppEnv>()
  /**
   * Everything needed to rebuild a user's learning state on a new device. Only aggregates plus the last
   * five attempts per question are read, so the response stays small however many answers there are.
   */
  .get('/progress', auth, async (c) => {
    const { db, user } = c.var;
    const ranked = db
      .select({
        qid: answers.qid,
        correct: answers.correct,
        ts: answers.ts,
        rn: sql<number>`row_number() over (partition by ${answers.qid} order by ${answers.ts} desc)`.as('rn'),
      })
      .from(answers)
      .where(eq(answers.userId, user.id))
      .as('ranked');
    const [totals, recent, cardRows, examRows, vocabRows, usage] = await db.batch([
      db
        .select({ qid: answers.qid, n: count(), c: sum(answers.correct).mapWith(Number) })
        .from(answers)
        .where(eq(answers.userId, user.id))
        .groupBy(answers.qid),
      db.select({ qid: ranked.qid, correct: ranked.correct, ts: ranked.ts }).from(ranked).where(lte(ranked.rn, 5)).orderBy(ranked.ts),
      db.select().from(cards).where(eq(cards.userId, user.id)),
      db.select().from(exams).where(eq(exams.userId, user.id)).orderBy(desc(exams.ts)).limit(30),
      db.select().from(vocab).where(eq(vocab.userId, user.id)),
      db
        .select({ answers: count(), translated: sum(answers.translated).mapWith(Number) })
        .from(answers)
        .where(eq(answers.userId, user.id)),
    ]);

    const progress: Record<string, { c: number; w: number; box: number; last: number; lastOk: boolean }> = {};
    for (const t of totals) progress[t.qid] = { c: t.c, w: t.n - t.c, box: 0, last: 0, lastOk: false };
    for (const a of recent) {
      const p = progress[a.qid];
      if (!p) continue;
      const ok = Boolean(a.correct);
      p.box = ok ? Math.min(p.box + 1, 5) : 0;
      p.last = a.ts;
      p.lastOk = ok;
    }
    return c.json({
      progress,
      cards: Object.fromEntries(cardRows.map((r) => [r.qid, { box: r.box, due: r.due, updated: r.updated }])),
      exams: examRows.map((e) => ({ id: e.id, ts: e.ts, score: e.score, total: e.total, durationS: e.durationS, wrong: e.wrong })),
      vocab: vocabRows.map(({ userId: _, ...w }) => w),
      usage: { answers: usage[0]?.answers ?? 0, translated: usage[0]?.translated ?? 0 },
    });
  })

  .post('/exams', auth, validate('json', examBody), async (c) => {
    const { db, user } = c.var;
    const body = c.req.valid('json');
    const qids = new Set<string>();
    const list = body.answers.filter((a) => !qids.has(a.qid) && !!qids.add(a.qid));
    const wrong = list.filter((a) => SOLUTIONS.get(a.qid) !== a.choice).map((a) => a.qid);
    const score = list.length - wrong.length;
    await db.batch([
      db
        .insert(exams)
        .values({
          id: body.id,
          userId: user.id,
          ts: Math.min(body.ts, Date.now()),
          score,
          total: 33,
          durationS: Math.min(Math.max(0, Math.round(body.durationS)), DAY_MS / 1000),
          wrong,
        })
        .onConflictDoNothing(),
      db.delete(exams).where(
        and(
          eq(exams.userId, user.id),
          notInArray(
            exams.id,
            db.select({ id: exams.id }).from(exams).where(eq(exams.userId, user.id)).orderBy(desc(exams.ts)).limit(EXAMS_KEPT),
          ),
        ),
      ),
    ]);
    return c.json({ ok: true, score });
  })

  .post('/cards', auth, validate('json', cardsBody), async (c) => {
    const { db, user } = c.var;
    const now = Date.now();
    const list = c.req.valid('json').cards;
    if (list.length) {
      const [first, ...rest] = list.map((k) =>
        db
          .insert(cards)
          // A device clock in the future would otherwise lock the card against every later update.
          .values({ userId: user.id, qid: k.qid, box: k.box, due: Math.min(Math.max(k.due, 0), now + 400 * DAY_MS), updated: Math.min(k.updated, now) })
          .onConflictDoUpdate({
            target: [cards.userId, cards.qid],
            set: { box: sql`excluded.box`, due: sql`excluded.due`, updated: sql`excluded.updated` },
            setWhere: sql`excluded.updated > ${cards.updated}`,
          }),
      );
      await db.batch([first, ...rest]);
    }
    return c.json({ accepted: list.length });
  })
  /** Upserts dictionary words (newest `updated` wins, like flashcards). */
  .post('/vocab', auth, validate('json', vocabBody), async (c) => {
    const { db, user } = c.var;
    const now = Date.now();
    const words = c.req.valid('json').words;
    if (!words.length) return c.json({ accepted: 0 });
    const [{ n }] = await db.select({ n: count() }).from(vocab).where(eq(vocab.userId, user.id));
    if (n >= VOCAB_MAX && words.some((w) => !w.deleted)) return c.json({ error: 'dictionary full' }, 409);
    const [first, ...rest] = words.map((w) => {
      const row = {
        ...w,
        gender: w.gender ?? null,
        qid: w.qid ?? null,
        userId: user.id,
        updated: Math.min(w.updated, now),
        addedAt: Math.min(w.addedAt, now),
        due: Math.min(Math.max(w.due, 0), now + 400 * DAY_MS),
      };
      return db
        .insert(vocab)
        .values(row)
        .onConflictDoUpdate({
          target: [vocab.userId, vocab.id],
          set: {
            word: sql`excluded.word`,
            translation: sql`excluded.translation`,
            gender: sql`excluded.gender`,
            box: sql`excluded.box`,
            due: sql`excluded.due`,
            updated: sql`excluded.updated`,
            deleted: sql`excluded.deleted`,
          },
          setWhere: sql`excluded.updated > ${vocab.updated}`,
        });
    });
    await db.batch([first, ...rest]);
    return c.json({ accepted: words.length });
  });
