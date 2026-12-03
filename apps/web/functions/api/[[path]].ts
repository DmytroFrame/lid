import { handle } from 'hono/cloudflare-pages';
import { app } from '@lid/api';

export const onRequest = handle(app);
