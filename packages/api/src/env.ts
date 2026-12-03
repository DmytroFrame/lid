import type { DrizzleD1Database } from 'drizzle-orm/d1';
import type * as schema from './db/schema';
import type { users } from './db/schema';

export type Bindings = { DB: D1Database; AI: Ai; LIVE: DurableObjectNamespace };
export type User = typeof users.$inferSelect;
export type Variables = { db: DrizzleD1Database<typeof schema>; user: User };
export type AppEnv = { Bindings: Bindings; Variables: Variables };
