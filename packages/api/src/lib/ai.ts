import { eq, sql } from 'drizzle-orm';
import type { Context } from 'hono';
import { AI_DAILY_LIMIT, AI_DAILY_LIMIT_PER_IP } from '@lid/shared/constants';
import { aiCache, aiUsage } from '../db/schema';
import type { AppEnv } from '../env';
import { hit } from '../middleware/rate-limit';
import { serverDay } from './time';

const MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

export class BadInput extends Error {}
export class LimitReached extends Error {}

/** In-flight generations per isolate, so simultaneous misses for the same key share one AI call. */
const inflight = new Map<string, Promise<unknown>>();

/**
 * Returns the cached result for `key`, or generates, validates and stores it. Generation is limited per
 * client IP and globally per day, because each miss is a paid model call.
 */
export async function cachedAi<T>(c: Context<AppEnv>, key: string, generate: () => Promise<T>): Promise<T> {
  const db = c.var.db;
  const hitRow = await db.select({ result: aiCache.result }).from(aiCache).where(eq(aiCache.key, key)).get();
  if (hitRow) return hitRow.result as T;

  let job = inflight.get(key) as Promise<T> | undefined;
  if (!job) {
    job = (async () => {
      if (!(await hit(c, 'ai', AI_DAILY_LIMIT_PER_IP, 86_400))) throw new LimitReached();
      const usage = await db
        .insert(aiUsage)
        .values({ day: serverDay(), n: 1 })
        .onConflictDoUpdate({ target: aiUsage.day, set: { n: sql`${aiUsage.n} + 1` } })
        .returning({ n: aiUsage.n })
        .get();
      if (usage.n > AI_DAILY_LIMIT) throw new LimitReached();
      const result = await generate();
      await db.insert(aiCache).values({ key, result, createdAt: Date.now() }).onConflictDoNothing().run();
      return result;
    })().finally(() => inflight.delete(key));
    inflight.set(key, job);
  }
  return job;
}

/** Asks the model for a JSON object and parses it, tolerating text around the JSON. */
export async function askJson(c: Context<AppEnv>, system: string, user: string, maxTokens: number): Promise<Record<string, unknown>> {
  const out = (await c.env.AI.run(MODEL as Parameters<Ai['run']>[0], {
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    max_tokens: maxTokens,
    temperature: 0.1,
  } as never)) as { response?: unknown };
  const r = out.response;
  if (r && typeof r === 'object') return r as Record<string, unknown>;
  const text = String(r ?? '');
  return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as Record<string, unknown>;
}

export function aiErrorResponse(c: Context<AppEnv>, e: unknown) {
  if (e instanceof BadInput) return c.json({ error: 'bad request' }, 400);
  if (e instanceof LimitReached) return c.json({ error: 'limit reached' }, 429);
  console.error('AI request failed', e);
  return c.json({ error: 'unavailable' }, 503);
}
