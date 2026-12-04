import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { answers, cards, exams, pushSubs, users, vocab, weekly } from '../db/schema';
import type { AppEnv } from '../env';
import { sha256 } from '../lib/crypto';
import { clientDay, publicUser } from '../lib/time';
import { auth } from '../middleware/auth';
import { rateLimit } from '../middleware/rate-limit';
import { dayQuery, registerBody, updateMeBody, validate } from '../validation';

export const usersRoutes = new Hono<AppEnv>()
  // Accounts are generated on the device; registration only stores the id and a hash of its secret.
  .post('/users', rateLimit('register', 10, 3600), validate('json', registerBody), async (c) => {
    const { id, secret, name, emoji, color } = c.req.valid('json');
    const res = await c.var.db
      .insert(users)
      .values({ id, tokenHash: await sha256(secret), name, emoji, color, createdAt: Date.now() })
      .onConflictDoNothing()
      .run();
    if (!res.meta.changes) return c.json({ error: 'exists' }, 409);
    return c.json({ ok: true }, 201);
  })

  .get('/me', auth, validate('query', dayQuery), (c) => c.json(publicUser(c.var.user, clientDay(c.req.valid('query').day))))

  .patch('/me', auth, validate('json', updateMeBody), async (c) => {
    const patch = c.req.valid('json');
    if (Object.keys(patch).length) await c.var.db.update(users).set(patch).where(eq(users.id, c.var.user.id)).run();
    return c.json({ ok: true });
  })

  /** Deletes the account and everything stored about it (GDPR Art. 17). */
  .delete('/me', auth, async (c) => {
    const { db, user } = c.var;
    await db.batch([
      db.delete(answers).where(eq(answers.userId, user.id)),
      db.delete(weekly).where(eq(weekly.userId, user.id)),
      db.delete(exams).where(eq(exams.userId, user.id)),
      db.delete(cards).where(eq(cards.userId, user.id)),
      db.delete(vocab).where(eq(vocab.userId, user.id)),
      db.delete(pushSubs).where(eq(pushSubs.userId, user.id)),
      db.delete(users).where(eq(users.id, user.id)),
    ]);
    return c.json({ ok: true });
  });
