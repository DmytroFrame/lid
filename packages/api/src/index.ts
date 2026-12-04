import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { withDb } from './db';
import type { AppEnv } from './env';
import { aiRoutes } from './routes/ai';
import { answersRoutes } from './routes/answers';
import { leaderboardRoutes } from './routes/leaderboard';
import { liveRoutes } from './routes/live';
import { progressRoutes } from './routes/progress';
import { pushRoutes } from './routes/push';
import { usersRoutes } from './routes/users';

export const app = new Hono<AppEnv>()
  .basePath('/api')
  .use(bodyLimit({ maxSize: 32 * 1024, onError: (c) => c.json({ error: 'payload too large' }, 413) }))
  .use(async (c, next) => {
    await next();
    if (c.res.status === 101) return; // WebSocket upgrade: headers are immutable
    // API responses are never cached by intermediaries unless a route opts in (AI results, see routes/ai.ts).
    if (!c.res.headers.has('Cache-Control')) c.header('Cache-Control', 'no-store');
    c.header('X-Content-Type-Options', 'nosniff');
  })
  .use(withDb)
  .route('/', usersRoutes)
  .route('/', answersRoutes)
  .route('/', leaderboardRoutes)
  .route('/', progressRoutes)
  .route('/', aiRoutes)
  .route('/', liveRoutes)
  .route('/', pushRoutes)
  .notFound((c) => c.json({ error: 'not found' }, 404))
  .onError((e, c) => {
    console.error('Unhandled error', e);
    return c.json({ error: 'internal error' }, 500);
  });

export type AppType = typeof app;
