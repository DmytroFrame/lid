const TOKEN_KEY = 'lid-admin-token';

// localStorage, so the installed app stays signed in (30-day sliding session, renewed by the server).
const read = () => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};
let token = read();
export const getToken = () => token;
export const setToken = (t: string | null) => {
  token = t;
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Private mode: the session lasts as long as the page.
  }
};

export class Unauthorized extends Error {}

/** Admin API client. Swaps in the renewed session token the server sends back. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(`/api${path}`, { ...init, headers });
  const renewed = res.headers.get('X-Admin-Token');
  if (renewed && res.ok) setToken(renewed);
  if (res.status === 401 && path !== '/login') {
    setToken(null);
    // The app shell listens for this and shows the login screen (expired or revoked session).
    window.dispatchEvent(new Event('admin-unauthorized'));
    throw new Unauthorized();
  }
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
  return body;
}

import { fmt, tNow } from './i18n';

export const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : '–');
export const ago = (ms: number | null) => {
  if (!ms) return '—';
  const min = Math.round((Date.now() - ms) / 60000);
  const t = tNow();
  if (min < 1) return t.justNow;
  if (min < 60) return fmt(t.minAgo, { n: min });
  const h = Math.round(min / 60);
  return h < 48 ? fmt(t.hAgo, { n: h }) : fmt(t.dAgo, { n: Math.round(h / 24) });
};
