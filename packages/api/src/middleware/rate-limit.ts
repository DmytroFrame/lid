import { lt, sql } from 'drizzle-orm';
import type { Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import type * as schema from '../db/schema';
import { rateLimits } from '../db/schema';
import type { AppEnv } from '../env';
import { sha256 } from '../lib/crypto';

/** Anything with a request, an execution context and a Drizzle client (the app and the admin API). */
type HitContext = Pick<Context, 'req' | 'executionCtx'> & { var: { db: DrizzleD1Database<typeof schema> } };

/**
 * Fixed-window counter in D1, keyed by a hash of the client IP (the raw IP is never stored).
 * pages.dev domains can't use WAF rate-limiting rules, so this is the in-app fallback.
 */
export async function hit(c: HitContext, bucket: string, limit: number, windowSec: number): Promise<boolean> {
  const ip = c.req.header('CF-Connecting-IP') ?? 'local';
  const now = Date.now();
  const window = Math.floor(now / (windowSec * 1000));
  const key = await sha256(`${bucket}|${ip}|${window}`);
  const row = await c.var.db
    .insert(rateLimits)
    .values({ key, n: 1, expiresAt: (window + 1) * windowSec * 1000 })
    .onConflictDoUpdate({ target: rateLimits.key, set: { n: sql`${rateLimits.n} + 1` } })
    .returning({ n: rateLimits.n })
    .get();
  // Opportunistic cleanup of expired windows keeps the table small.
  if (Math.random() < 0.02) c.executionCtx.waitUntil(c.var.db.delete(rateLimits).where(lt(rateLimits.expiresAt, now)).run());
  return row.n <= limit;
}

export const rateLimit = (bucket: string, limit: number, windowSec: number) =>
  createMiddleware<AppEnv>(async (c, next) => {
    if (!(await hit(c, bucket, limit, windowSec))) return c.json({ error: 'too many requests' }, 429);
    await next();
  });
