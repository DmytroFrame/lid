import { and, desc, eq, notInArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { pushSubs } from '../db/schema';
import type { AppEnv } from '../env';
import { auth } from '../middleware/auth';
import { rateLimit } from '../middleware/rate-limit';
import { pushText } from '@lid/shared/push';
import { fcmToken, nativePushBody, pushBody, pushDevice, pushEndpoint, validate } from '../validation';

/** Devices one account may register for notifications (phone, tablet, laptop…), web and native together. */
const MAX_DEVICES = 5;

type Db = AppEnv['Variables']['db'];
type Row = typeof pushSubs.$inferInsert;
type DeviceFields = Omit<Row, 'id' | 'endpoint' | 'createdAt' | 'updatedAt'>;

/** Creates or updates one device (also moves it to this account after an account switch), then applies the cap. */
async function upsertDevice(db: Db, userId: string, endpoint: string, fields: DeviceFields) {
  const now = Date.now();
  const set = { ...fields, updatedAt: now };
  await db
    .insert(pushSubs)
    .values({ id: crypto.randomUUID(), endpoint, createdAt: now, ...set })
    .onConflictDoUpdate({ target: pushSubs.endpoint, set })
    .run();
  // Keep only the most recently updated devices.
  const keep = await db
    .select({ id: pushSubs.id })
    .from(pushSubs)
    .where(eq(pushSubs.userId, userId))
    .orderBy(desc(pushSubs.updatedAt))
    .limit(MAX_DEVICES)
    .all();
  await db
    .delete(pushSubs)
    .where(and(eq(pushSubs.userId, userId), notInArray(pushSubs.id, keep.map((k) => k.id))))
    .run();
}

/**
 * Push subscriptions: Web Push for the PWA, FCM tokens for the native app. Sending happens in the lid-live
 * worker (cron + live room), which also holds the VAPID private key and the FCM service account; the app
 * only asks it for the public key.
 */
export const pushRoutes = new Hono<AppEnv>()
  .get('/push/key', async (c) => {
    const room = c.env.LIVE.get(c.env.LIVE.idFromName('global'));
    const res = await room.fetch('https://live/push/key');
    if (!res.ok) return c.json({ error: 'push not configured' }, 503);
    c.header('Cache-Control', 'public, max-age=3600');
    return c.json(await res.json<{ key: string }>());
  })

  .put('/push', auth, validate('json', pushBody), async (c) => {
    const { db, user } = c.var;
    const s = c.req.valid('json');
    await upsertDevice(db, user.id, s.endpoint, {
      userId: user.id,
      kind: 'web',
      platform: null,
      p256dh: s.keys.p256dh,
      auth: s.keys.auth,
      tz: s.tz,
      lang: s.lang,
      remindAt: s.remindAt,
      streakAlerts: s.streakAlerts,
      liveAlerts: s.liveAlerts,
    });
    return c.json({ ok: true });
  })

  /** The native app registers its FCM token (on every start and whenever FCM rotates it). */
  .put('/push/native', auth, validate('json', nativePushBody), async (c) => {
    const { db, user } = c.var;
    const s = c.req.valid('json');
    await upsertDevice(db, user.id, s.token, {
      userId: user.id,
      kind: 'fcm',
      platform: s.platform,
      p256dh: '',
      auth: '',
      tz: s.tz,
      lang: s.lang,
      remindAt: s.remindAt,
      streakAlerts: s.streakAlerts,
      liveAlerts: s.liveAlerts,
    });
    return c.json({ ok: true });
  })

  /** Sends a test notification to this device (lets users check that notifications really arrive). */
  .post('/push/test', auth, rateLimit('push-test', 5, 3600), validate('json', pushDevice), async (c) => {
    const { db, user } = c.var;
    const body = c.req.valid('json');
    const sub = await db
      .select({ id: pushSubs.id, lang: pushSubs.lang })
      .from(pushSubs)
      .where(
        and(
          eq(pushSubs.userId, user.id),
          'token' in body
            ? and(eq(pushSubs.kind, 'fcm'), eq(pushSubs.endpoint, body.token))
            : and(eq(pushSubs.kind, 'web'), eq(pushSubs.endpoint, body.endpoint)),
        ),
      )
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
      .where(and(eq(pushSubs.userId, user.id), eq(pushSubs.kind, 'web'), eq(pushSubs.endpoint, c.req.valid('json').endpoint)))
      .run();
    return c.json({ ok: true });
  })

  /** Called on sign-out or when the user turns notifications off in the app. */
  .delete('/push/native', auth, validate('json', z.object({ token: fcmToken })), async (c) => {
    const { db, user } = c.var;
    await db
      .delete(pushSubs)
      .where(and(eq(pushSubs.userId, user.id), eq(pushSubs.kind, 'fcm'), eq(pushSubs.endpoint, c.req.valid('json').token)))
      .run();
    return c.json({ ok: true });
  });
