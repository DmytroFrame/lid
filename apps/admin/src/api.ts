const TOKEN_KEY = 'lid-admin-token';

export const getToken = () => sessionStorage.getItem(TOKEN_KEY);
export const setToken = (t: string | null) => (t ? sessionStorage.setItem(TOKEN_KEY, t) : sessionStorage.removeItem(TOKEN_KEY));

export class Unauthorized extends Error {}

/** Admin API client. The session token lives in sessionStorage: closing the tab signs out. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set('Content-Type', 'application/json');
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(`/api${path}`, { ...init, headers });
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

export const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : '–');
export const ago = (ms: number | null) => {
  if (!ms) return '—';
  const min = Math.round((Date.now() - ms) / 60000);
  if (min < 1) return 'щойно';
  if (min < 60) return `${min} хв тому`;
  const h = Math.round(min / 60);
  return h < 48 ? `${h} год тому` : `${Math.round(h / 24)} дн тому`;
};
