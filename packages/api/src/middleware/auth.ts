import { eq } from 'drizzle-orm';
import { createMiddleware } from 'hono/factory';
import { users } from '../db/schema';
import type { AppEnv } from '../env';
import { safeEqual, sha256 } from '../lib/crypto';

const unauthorized = { error: 'unauthorized' } as const;

/**
 * `Authorization: Bearer <userId>.<secret>`. The account is generated on the device; the server only
 * stores a SHA-256 of the 256-bit secret.
 */
export const auth = createMiddleware<AppEnv>(async (c, next) => {
  const token = c.req.header('Authorization')?.replace(/^Bearer /, '') ?? '';
  const [id, secret, extra] = token.split('.');
  if (!id || !secret || extra !== undefined || id.length > 40 || secret.length > 80) return c.json(unauthorized, 401);
  const user = await c.var.db.select().from(users).where(eq(users.id, id)).get();
  if (!user || !safeEqual(user.tokenHash, await sha256(secret))) return c.json(unauthorized, 401);
  c.set('user', user);
  await next();
});
