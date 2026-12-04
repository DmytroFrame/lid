import { and, desc, eq, notInArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { pushSubs } from '../db/schema';
import type { AppEnv } from '../env';
import { auth } from '../middleware/auth';
import { rateLimit } from '../middleware/rate-limit';
import { pushText } from '@lid/shared/push';
import { pushBody, pushEndpoint, validate } from '../validation';

/** Devices one account may register for notifications (phone, tablet, laptop…). */
const MAX_DEVICES = 5;

/**
 * Web Push subscriptions. Sending happens in the lid-live worker (cron + live room), which also holds the
 * VAPID private key; the app only asks it for the public key.
 */
export const pushRoutes = new Hono<AppEnv>()
  .get('/push/key', async (c) => {
    const room = c.env.LIVE.get(c.env.LIVE.idFromName('global'));
    const res = await room.fetch('https://live/push/key');
    if (!res.ok) return c.json({ error: 'push not configured' }, 503);
    c.header('Cache-Control', 'public, max-age=3600');
    return c.json(await res.json<{ key: string }>());
  })

  /** Creates or updates this device's subscription (also moves it to this account after an account switch). */
  .put('/push', auth, validate('json', pushBody), async (c) => {
    const { db, user } = c.var;
    const s = c.req.valid('json');
    const now = Date.now();
    const fields = {
      userId: user.id,
      p256dh: s.keys.p256dh,
      auth: s.keys.auth,
      tz: s.tz,
      lang: s.lang,
      remindAt: s.remindAt,
      streakAlerts: s.streakAlerts,
      liveAlerts: s.liveAlerts,
      updatedAt: now,
    };
    await db
      .insert(pushSubs)
      .values({ id: crypto.randomUUID(), endpoint: s.endpoint, createdAt: now, ...fields })
      .onConflictDoUpdate({ target: pushSubs.endpoint, set: fields })
      .run();
    // Keep only the most recently updated devices.
    const keep = await db
      .select({ id: pushSubs.id })
      .from(pushSubs)
      .where(eq(pushSubs.userId, user.id))
      .orderBy(desc(pushSubs.updatedAt))
      .limit(MAX_DEVICES)
      .all();
    await db
      .delete(pushSubs)
      .where(and(eq(pushSubs.userId, user.id), notInArray(pushSubs.id, keep.map((k) => k.id))))
      .run();
    return c.json({ ok: true });
  })

  /** Sends a test notification to this device (lets users check that notifications really arrive). */
  .post('/push/test', auth, rateLimit('push-test', 5, 3600), validate('json', z.object({ endpoint: pushEndpoint })), async (c) => {
    const { db, user } = c.var;
    const sub = await db
      .select({ id: pushSubs.id, lang: pushSubs.lang })
      .from(pushSubs)
      .where(and(eq(pushSubs.userId, user.id), eq(pushSubs.endpoint, c.req.valid('json').endpoint)))
      .get();
    if (!sub) return c.json({ error: 'not subscribed' }, 404);
    const room = c.env.LIVE.get(c.env.LIVE.idFromName('global'));
    await room.fetch('https://live/push/enqueue', {
      method: 'POST',
      body: JSON.stringify([{ ids: [sub.id], payload: pushText(sub.lang, 'test'), ttl: 600, urgency: 'high' }]),
    });
    return c.json({ ok: true });
  })

  .delete('/push', auth, validate('json', z.object({ endpoint: pushEndpoint })), async (c) => {
    const { db, user } = c.var;
    await db
      .delete(pushSubs)
      .where(and(eq(pushSubs.userId, user.id), eq(pushSubs.endpoint, c.req.valid('json').endpoint)))
      .run();
    return c.json({ ok: true });
  });
