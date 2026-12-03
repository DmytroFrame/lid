import { handle } from 'hono/cloudflare-pages';
import { adminApp } from '@lid/api/admin';

export const onRequest = handle(adminApp);
