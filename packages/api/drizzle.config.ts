import { defineConfig } from 'drizzle-kit';

// Generates SQL migrations from server/db/schema.ts; they are applied with `wrangler d1 migrations apply`.
export default defineConfig({
  dialect: 'sqlite',
  schema: './server/db/schema.ts',
  out: './migrations',
});
