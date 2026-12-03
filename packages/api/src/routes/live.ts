import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { hit } from '../middleware/rate-limit';

/**
 * WebSocket entry of the live test. The room (a Durable Object in the lid-live worker) authenticates the
 * socket with the first message, so the account secret never appears in a URL or access log.
 */
export const liveRoutes = new Hono<AppEnv>().get('/live', async (c) => {
  if (c.req.header('Upgrade') !== 'websocket') return c.json({ error: 'expected websocket' }, 426);
  // A whole class may share one school IP, so the limit is generous; it only stops reconnect floods.
  if (!(await hit(c, 'live-connect', 300, 60))) return c.json({ error: 'too many requests' }, 429);
  const room = c.env.LIVE.get(c.env.LIVE.idFromName('global'));
  // Workers-types Response vs. the global one: same object at runtime.
  return room.fetch(c.req.raw) as unknown as Response;
});
