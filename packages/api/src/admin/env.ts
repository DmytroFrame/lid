import type { DrizzleD1Database } from 'drizzle-orm/d1';
import type * as schema from '../db/schema';

export type AdminBindings = { DB: D1Database; LIVE: DurableObjectNamespace; ADMIN_PASSWORD: string };
export type AdminEnv = { Bindings: AdminBindings; Variables: { db: DrizzleD1Database<typeof schema> } };
