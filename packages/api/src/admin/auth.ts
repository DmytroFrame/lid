import type { Context, Next } from 'hono';
import { safeEqual, sha256 } from '../lib/crypto';
import type { AdminEnv } from './env';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Sessions last 30 days and are renewed while in use, so the installed admin app stays signed in. */
const SESSION_MS = 30 * DAY_MS;
const RENEW_AFTER_MS = DAY_MS;
const enc = new TextEncoder();

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** HMAC key derived from the admin password: changing the password signs everyone out. */
async function key(password: string) {
  return crypto.subtle.importKey('raw', enc.encode(`lid-admin-session|${password}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function issueToken(password: string): Promise<string> {
  const payload = b64url(enc.encode(JSON.stringify({ exp: Date.now() + SESSION_MS })));
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await key(password), enc.encode(payload)));
  return `${payload}.${b64url(sig)}`;
}

/** Expiry time of a valid token, or 0. */
async function verifyToken(token: string, password: string): Promise<number> {
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return 0;
  const expected = b64url(new Uint8Array(await crypto.subtle.sign('HMAC', await key(password), enc.encode(payload))));
  if (!safeEqual(expected, sig)) return 0;
  try {
    const { exp } = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { exp: number };
    return typeof exp === 'number' && exp > Date.now() ? exp : 0;
  } catch {
    return 0;
  }
}

/** Constant-time password check (compares digests so lengths never leak). */
export async function passwordMatches(input: string, password: string) {
  return safeEqual(await sha256(input), await sha256(password));
}

export async function requireAdmin(c: Context<AdminEnv>, next: Next) {
  const password = c.env.ADMIN_PASSWORD;
  if (!password || password.length < 12) return c.json({ error: 'admin password not configured' }, 503);
  const token = c.req.header('Authorization')?.replace(/^Bearer /, '') ?? '';
  const exp = await verifyToken(token, password);
  if (!exp) return c.json({ error: 'unauthorized' }, 401);
  await next();
  // Sliding session: at most once a day hand out a fresh token; the client swaps it in.
  if (exp - Date.now() < SESSION_MS - RENEW_AFTER_MS) c.header('X-Admin-Token', await issueToken(password));
}
