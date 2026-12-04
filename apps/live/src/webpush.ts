/**
 * Web Push request builder on Web Crypto: VAPID (RFC 8292) authentication and aes128gcm payload
 * encryption (RFC 8291 / RFC 8188). Verified by decrypting in tests/push-unit.ts.
 */

const enc = new TextEncoder();

export const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (ch) => ch.charCodeAt(0));

const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) {
    out.set(p, i);
    i += p.length;
  }
  return out;
};

async function hmac(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}

/** The application server key browsers subscribe with: the uncompressed P-256 point of the private JWK. */
export function vapidPublicKey(privateJwk: string): string {
  const { x, y } = JSON.parse(privateJwk) as { x: string; y: string };
  return b64url(concat(new Uint8Array([4]), fromB64url(x), fromB64url(y)));
}

async function vapidAuthorization(endpoint: string, privateJwk: string, contact: string): Promise<string> {
  const { kty, crv, x, y, d } = JSON.parse(privateJwk) as JsonWebKey;
  const key = await crypto.subtle.importKey('jwk', { kty, crv, x, y, d }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const header = b64url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64url(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: contact })));
  // Web Crypto returns the raw r||s signature that ES256 JWTs use.
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${header}.${claims}`)));
  return `vapid t=${header}.${claims}.${b64url(sig)}, k=${vapidPublicKey(privateJwk)}`;
}

/** Encrypts the payload for one subscription as a single aes128gcm record. */
async function encrypt(payload: Uint8Array, p256dh: string, authSecret: string): Promise<Uint8Array> {
  const uaPublic = fromB64url(p256dh);
  const auth = fromB64url(authSecret);
  const local = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const asPublic = new Uint8Array((await crypto.subtle.exportKey('raw', local.publicKey)) as ArrayBuffer);
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  // workers-types spells the standard `public` member as `$public`; the runtime reads `public`.
  const ecdhParams = { name: 'ECDH', public: uaKey } as unknown as SubtleCryptoDeriveKeyAlgorithm;
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits(ecdhParams, local.privateKey, 256));
  const salt = crypto.getRandomValues(new Uint8Array(16));

  // HKDF with a single output block, written out with HMAC (RFC 8291 §3.4, RFC 8188 §2.2).
  const prkKey = await hmac(auth, ecdh);
  const ikm = await hmac(prkKey, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic, new Uint8Array([1])));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, enc.encode('Content-Encoding: aes128gcm\0\x01'))).slice(0, 16);
  const nonce = (await hmac(prk, enc.encode('Content-Encoding: nonce\0\x01'))).slice(0, 12);

  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  // 0x02 marks the last (and only) record; no extra padding.
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(payload, new Uint8Array([2]))));
  const header = new Uint8Array(21);
  header.set(salt);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  return concat(header, asPublic, ciphertext);
}

export type PushRequestOptions = {
  privateJwk: string;
  subscription: { endpoint: string; p256dh: string; auth: string };
  payload: unknown;
  /** VAPID "sub": a mailto: or https: contact for the push service. */
  contact: string;
  ttl: number;
  urgency: 'very-low' | 'low' | 'normal' | 'high';
  /** Replaces an undelivered message with the same topic (max 32 URL-safe characters). */
  topic?: string;
};

export async function buildPushRequest(o: PushRequestOptions): Promise<{ endpoint: string; init: RequestInit }> {
  const body = await encrypt(enc.encode(JSON.stringify(o.payload)), o.subscription.p256dh, o.subscription.auth);
  const headers: Record<string, string> = {
    Authorization: await vapidAuthorization(o.subscription.endpoint, o.privateJwk, o.contact),
    'Content-Encoding': 'aes128gcm',
    'Content-Type': 'application/octet-stream',
    TTL: String(o.ttl),
    Urgency: o.urgency,
  };
  if (o.topic) headers.Topic = o.topic;
  return { endpoint: o.subscription.endpoint, init: { method: 'POST', headers, body } };
}
