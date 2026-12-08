/**
 * Firebase Cloud Messaging HTTP v1 on Web Crypto: a service-account RS256 JWT is exchanged for an OAuth
 * access token, which then authorizes the sends. Android gets the message directly, iOS through the APNs key
 * uploaded to the Firebase project. Verified in tests/push-unit.ts.
 */
import type { PushPayload } from '@lid/shared/push';
import { b64url } from './webpush';

const enc = new TextEncoder();

/** The only hosts native delivery ever talks to (never URLs taken from the secret or from the database). */
export const OAUTH_URL = 'https://oauth2.googleapis.com/token';
const FCM_ORIGIN = 'https://fcm.googleapis.com';
const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
/** A cached access token is replaced this long before Google's expiry. */
const REFRESH_MARGIN_MS = 5 * 60 * 1000;

export type ServiceAccount = { project_id: string; client_email: string; private_key: string };
export type AccessToken = { token: string; expiresAt: number; /** which service account it belongs to */ account: string };

/** Reads the FCM_SERVICE_ACCOUNT secret (the JSON key file from the Firebase console); null if unusable. */
export function parseServiceAccount(json: string | undefined): ServiceAccount | null {
  if (!json) return null;
  try {
    const sa = JSON.parse(json) as Partial<ServiceAccount>;
    if (typeof sa.project_id !== 'string' || !/^[a-z0-9][a-z0-9-]{3,62}$/.test(sa.project_id)) return null;
    if (typeof sa.client_email !== 'string' || !sa.client_email.includes('@')) return null;
    if (typeof sa.private_key !== 'string' || !sa.private_key.includes('PRIVATE KEY')) return null;
    return { project_id: sa.project_id, client_email: sa.client_email, private_key: sa.private_key };
  } catch {
    return null;
  }
}

export const accountKey = (sa: ServiceAccount) => `${sa.project_id}|${sa.client_email}`;

export const isFresh = (t: AccessToken | null | undefined, sa: ServiceAccount, now = Date.now()): t is AccessToken =>
  !!t && t.account === accountKey(sa) && t.expiresAt - REFRESH_MARGIN_MS > now;

async function importPrivateKey(pem: string): Promise<CryptoKey> {
  // Tolerate keys pasted with literal "\n" sequences instead of line breaks.
  const body = pem
    .replace(/\\n/g, '\n')
    .replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const der = Uint8Array.from(atob(body), (ch) => ch.charCodeAt(0));
  return crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
}

/** The signed assertion for Google's OAuth token endpoint (RFC 7523), valid for one hour. */
export async function serviceAccountJwt(sa: ServiceAccount, now = Date.now()): Promise<string> {
  const iat = Math.floor(now / 1000);
  const header = b64url(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claims = b64url(enc.encode(JSON.stringify({ iss: sa.client_email, scope: SCOPE, aud: OAUTH_URL, iat, exp: iat + 3600 })));
  const key = await importPrivateKey(sa.private_key);
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(`${header}.${claims}`)));
  return `${header}.${claims}.${b64url(sig)}`;
}

/** One subrequest to Google; the result is cached by the caller until shortly before it expires. */
export async function fetchAccessToken(sa: ServiceAccount, now = Date.now()): Promise<AccessToken> {
  const res = await fetch(OAUTH_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: await serviceAccountJwt(sa, now) }),
  });
  if (!res.ok) throw new Error(`oauth token request answered ${res.status}`);
  const { access_token, expires_in } = await res.json<{ access_token: string; expires_in: number }>();
  return { token: access_token, expiresAt: now + expires_in * 1000, account: accountKey(sa) };
}

export type FcmOptions = { ttl: number; urgency: 'normal' | 'high' };

/** The v1 message for one device: a visible notification on both platforms, collapsed by tag. */
export function fcmMessage(token: string, payload: PushPayload, o: FcmOptions, now = Date.now()) {
  const high = o.urgency === 'high';
  return {
    message: {
      token,
      notification: { title: payload.title, body: payload.body },
      data: { url: payload.url, tag: payload.tag },
      android: {
        priority: high ? 'HIGH' : 'NORMAL',
        ttl: `${o.ttl}s`,
        collapse_key: payload.tag,
        notification: { tag: payload.tag, channel_id: payload.tag === 'live' ? 'live' : 'reminders' },
      },
      apns: {
        headers: {
          'apns-collapse-id': payload.tag,
          'apns-priority': high ? '10' : '5',
          'apns-expiration': String(Math.floor(now / 1000) + o.ttl),
        },
        payload: { aps: { sound: 'default', 'thread-id': payload.tag } },
      },
    },
  };
}

export function buildFcmRequest(projectId: string, accessToken: string, message: unknown): { url: string; init: RequestInit } {
  return {
    url: `${FCM_ORIGIN}/v1/projects/${encodeURIComponent(projectId)}/messages:send`,
    init: {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(message),
    },
  };
}

type FcmErrorBody = {
  error?: {
    status?: string;
    message?: string;
    details?: { '@type'?: string; errorCode?: string; fieldViolations?: { field?: string }[] }[];
  };
};

/**
 * ok: delivered to FCM. gone: the token is dead or invalid, delete the device. auth: the access token was
 * rejected (drop the cached one). error: anything else (quota, server errors, a malformed message).
 */
export function classifyFcmResponse(status: number, body: unknown): 'ok' | 'gone' | 'auth' | 'error' {
  if (status >= 200 && status < 300) return 'ok';
  if (status === 404) return 'gone';
  if (status === 401) return 'auth';
  const err = (body as FcmErrorBody | null)?.error;
  const codes = (err?.details ?? []).map((d) => d.errorCode);
  if (codes.includes('UNREGISTERED')) return 'gone';
  if (status === 400 && (codes.includes('INVALID_ARGUMENT') || err?.status === 'INVALID_ARGUMENT')) {
    // INVALID_ARGUMENT also covers a malformed message; only a bad token may cost the device its subscription.
    const tokenField = (err?.details ?? []).some((d) => d.fieldViolations?.some((v) => v.field === 'message.token'));
    if (tokenField || /registration token/i.test(err?.message ?? '')) return 'gone';
  }
  return 'error';
}
