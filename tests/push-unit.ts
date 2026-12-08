// Unit checks for notifications: scheduling rules, Web Push encryption (decrypted per RFC 8291) and FCM HTTP v1.
// Run: npx tsx tests/push-unit.ts
import { createDecipheriv, createECDH, createHmac, randomBytes } from 'node:crypto';
import { duePush, isPushEndpoint, localClock, pushText, type ScheduleState } from '../packages/shared/src/push';
import { buildPushRequest, vapidPublicKey } from '../apps/live/src/webpush';
import { buildFcmRequest, classifyFcmResponse, fcmMessage, parseServiceAccount, serviceAccountJwt, type AccessToken } from '../apps/live/src/fcm';
import { deliver, PUSH_SLICE, sliceSize, type PushJob, type TokenCache } from '../apps/live/src/push';

let failed = 0;
const check = (name: string, ok: boolean, info = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name} ${ok ? '' : info}`);
  if (!ok) failed++;
};

// --- scheduling (Berlin, winter: UTC+1) ---
const at = (hhmm: string, day = '2026-12-04') => Date.parse(`${day}T${hhmm}:00+01:00`);
const base: ScheduleState = {
  tz: 'Europe/Berlin',
  remindAt: 18 * 60,
  streakAlerts: true,
  sentDaily: null,
  sentStreak1: null,
  sentStreak2: null,
  streak: 5,
  streakDay: '2026-12-03',
};
check('local clock in Berlin', JSON.stringify(localClock('Europe/Berlin', at('19:05'))) === JSON.stringify({ day: '2026-12-04', minutes: 19 * 60 + 5 }));
check('local clock in Bangkok is next day', localClock('Asia/Bangkok', at('23:30')).day === '2026-12-05');
check('nothing before 19:00 while streak alive', duePush(base, at('18:10')) === null);
check('streak alert 1 at 19:00', duePush(base, at('19:00')) === 'streak1');
check('streak alert 1 not twice', duePush({ ...base, sentStreak1: '2026-12-04' }, at('19:30')) === null);
check('streak alert 1 expires after grace', duePush(base, at('20:45')) === null);
check('last call at 22:30', duePush({ ...base, sentStreak1: '2026-12-04' }, at('22:31')) === 'streak2');
check('nothing once today’s goal is met', duePush({ ...base, streakDay: '2026-12-04' }, at('22:31')) === null);
check('daily reminder when streak is broken', duePush({ ...base, streakDay: '2026-12-01' }, at('18:05')) === 'daily');
check('daily reminder when streak alerts are off', duePush({ ...base, streakAlerts: false }, at('18:05')) === 'daily');
check('daily reminder off', duePush({ ...base, streakAlerts: false, remindAt: null }, at('18:05')) === null);
check('daily reminder not twice', duePush({ ...base, streakDay: null, sentDaily: '2026-12-04' }, at('18:20')) === null);
check('reminder uses device time zone', duePush({ ...base, streakDay: null, tz: 'Asia/Bangkok' }, Date.parse('2026-12-04T11:05:00Z')) === 'daily');

// --- endpoints and texts ---
check('FCM endpoint allowed', isPushEndpoint('https://fcm.googleapis.com/fcm/send/abc'));
check('Apple endpoint allowed', isPushEndpoint('https://web.push.apple.com/QK1x'));
check('Mozilla endpoint allowed', isPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/x'));
check('arbitrary host rejected', !isPushEndpoint('https://evil.example.com/fcm.googleapis.com'));
check('look-alike host rejected', !isPushEndpoint('https://fcm.googleapis.com.evil.com/x'));
check('http rejected', !isPushEndpoint('http://fcm.googleapis.com/x'));
check('texts filled', pushText('uk', 'streak2', { n: 12 }).body.includes('12') && pushText('de', 'live', { name: 'Frau Weber' }).body.includes('Frau Weber'));
check('unknown language falls back to English', pushText('xx', 'daily').title === pushText('en', 'daily').title);

// --- encryption round trip ---
const { privateKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const jwk = JSON.stringify(await crypto.subtle.exportKey('jwk', privateKey));
check('VAPID public key is an uncompressed P-256 point', Buffer.from(vapidPublicKey(jwk), 'base64url').length === 65);

const ua = createECDH('prime256v1');
ua.generateKeys();
const authSecret = randomBytes(16);
const payload = pushText('en', 'streak1', { n: 3 });
const req = await buildPushRequest({
  privateJwk: jwk,
  subscription: { endpoint: 'https://fcm.googleapis.com/fcm/send/x', p256dh: ua.getPublicKey().toString('base64url'), auth: authSecret.toString('base64url') },
  payload,
  contact: 'https://example.com',
  ttl: 60,
  urgency: 'normal',
  topic: 'reminder',
});
const body = Buffer.from(req.init.body as Uint8Array);
check('aes128gcm record header', body.readUInt32BE(16) === 4096 && body[20] === 65);
const salt = body.subarray(0, 16);
const idlen = body[20];
const asPublic = body.subarray(21, 21 + idlen);
const hmac = (key: Buffer, data: Buffer) => createHmac('sha256', key).update(data).digest();
const ecdh = ua.computeSecret(asPublic);
const prkKey = hmac(authSecret, ecdh);
const ikm = hmac(prkKey, Buffer.concat([Buffer.from('WebPush: info\0'), ua.getPublicKey(), asPublic, Buffer.from([1])]));
const prk = hmac(salt, ikm);
const cek = hmac(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01')).subarray(0, 16);
const nonce = hmac(prk, Buffer.from('Content-Encoding: nonce\0\x01')).subarray(0, 12);
const ct = body.subarray(21 + idlen);
const decipher = createDecipheriv('aes-128-gcm', cek, nonce);
decipher.setAuthTag(ct.subarray(ct.length - 16));
const plain = Buffer.concat([decipher.update(ct.subarray(0, ct.length - 16)), decipher.final()]);
const end = plain.lastIndexOf(2);
check('payload decrypts to the sent JSON', JSON.stringify(JSON.parse(plain.subarray(0, end).toString())) === JSON.stringify(payload));
const headers = new Headers(req.init.headers);
check('aes128gcm content encoding', headers.get('content-encoding') === 'aes128gcm');
// The VAPID JWT must verify with the public key the browser subscribed with.
const [, token, k] = /^vapid t=([^,]+), k=(.+)$/.exec(headers.get('authorization') ?? '') ?? [];
const [h, c, sig] = token.split('.');
const pub = await crypto.subtle.importKey('raw', Buffer.from(k, 'base64url'), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
check('VAPID signature verifies', await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, Buffer.from(sig, 'base64url'), Buffer.from(`${h}.${c}`)));
const claims = JSON.parse(Buffer.from(c, 'base64url').toString());
check('VAPID claims', claims.aud === 'https://fcm.googleapis.com' && claims.sub === 'https://example.com' && claims.exp > Date.now() / 1000);
check('TTL / urgency / topic headers', headers.get('ttl') === '60' && headers.get('urgency') === 'normal' && headers.get('topic') === 'reminder');

// --- FCM HTTP v1 (native app) ---
const rsa = (await crypto.subtle.generateKey(
  { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
  true,
  ['sign', 'verify'],
)) as CryptoKeyPair;
const pkcs8 = Buffer.from(await crypto.subtle.exportKey('pkcs8', rsa.privateKey)).toString('base64');
const pem = `-----BEGIN PRIVATE KEY-----\n${pkcs8.match(/.{1,64}/g)!.join('\n')}\n-----END PRIVATE KEY-----\n`;
const saJson = JSON.stringify({ type: 'service_account', project_id: 'lid-test-123', client_email: 'push@lid-test-123.iam.gserviceaccount.com', private_key: pem, token_uri: 'https://evil.example.com/token' });
const sa = parseServiceAccount(saJson)!;
check('service account parsed', sa?.project_id === 'lid-test-123');
check('service account: broken JSON / missing key / odd project id rejected', !parseServiceAccount('{') && !parseServiceAccount(JSON.stringify({ ...JSON.parse(saJson), private_key: 'x' })) && !parseServiceAccount(JSON.stringify({ ...JSON.parse(saJson), project_id: '../x' })) && !parseServiceAccount(undefined));
check('service account: key with literal \\n accepted', !!(await serviceAccountJwt({ ...sa, private_key: pem.replace(/\n/g, '\\n') }).catch(() => null)));

const now = Date.parse('2026-12-08T10:00:00Z');
const jwt = await serviceAccountJwt(sa, now);
const [jh, jc, js] = jwt.split('.');
const jwtHeader = JSON.parse(Buffer.from(jh, 'base64url').toString());
const jwtClaims = JSON.parse(Buffer.from(jc, 'base64url').toString());
check('JWT header is RS256', jwtHeader.alg === 'RS256' && jwtHeader.typ === 'JWT');
check(
  'JWT claims',
  jwtClaims.iss === sa.client_email && jwtClaims.aud === 'https://oauth2.googleapis.com/token' && jwtClaims.scope === 'https://www.googleapis.com/auth/firebase.messaging' && jwtClaims.iat === now / 1000 && jwtClaims.exp === now / 1000 + 3600,
  JSON.stringify(jwtClaims),
);
check('JWT RS256 signature verifies with the public key', await crypto.subtle.verify('RSASSA-PKCS1-v1_5', rsa.publicKey, Buffer.from(js, 'base64url'), Buffer.from(`${jh}.${jc}`)));

const live = pushText('de', 'live', { name: 'Frau Weber' });
const msg = fcmMessage('tok:en', live, { ttl: 1800, urgency: 'high' }, now).message;
check('FCM message: token, notification, data', msg.token === 'tok:en' && msg.notification.title === live.title && msg.notification.body === live.body && msg.data.url === '/' && msg.data.tag === 'live');
check('FCM message: android', msg.android.priority === 'HIGH' && msg.android.ttl === '1800s' && msg.android.collapse_key === 'live' && msg.android.notification.tag === 'live' && msg.android.notification.channel_id === 'live');
check(
  'FCM message: apns',
  msg.apns.headers['apns-collapse-id'] === 'live' && msg.apns.headers['apns-priority'] === '10' && msg.apns.headers['apns-expiration'] === String(now / 1000 + 1800) && msg.apns.payload.aps.sound === 'default' && msg.apns.payload.aps['thread-id'] === 'live',
);
const reminder = fcmMessage('t', pushText('en', 'daily'), { ttl: 60, urgency: 'normal' }).message;
check('FCM message: reminders channel, normal priority', reminder.android.notification.channel_id === 'reminders' && reminder.android.priority === 'NORMAL' && reminder.apns.headers['apns-priority'] === '5');
check('FCM message: data values are strings', Object.values(msg.data).every((v) => typeof v === 'string'));
const fcmReq = buildFcmRequest(sa.project_id, 'ya29.x', { message: msg });
check('FCM request', fcmReq.url === 'https://fcm.googleapis.com/v1/projects/lid-test-123/messages:send' && new Headers(fcmReq.init.headers).get('authorization') === 'Bearer ya29.x');

const fcmError = (status: string, errorCode?: string, message = '', field?: string) => ({
  error: {
    status,
    message,
    details: [
      ...(errorCode ? [{ '@type': 'type.googleapis.com/google.firebase.fcm.v1.FcmError', errorCode }] : []),
      ...(field ? [{ '@type': 'type.googleapis.com/google.rpc.BadRequest', fieldViolations: [{ field }] }] : []),
    ],
  },
});
check('FCM 200 → ok', classifyFcmResponse(200, { name: 'projects/x/messages/1' }) === 'ok');
check('FCM 404 → gone', classifyFcmResponse(404, fcmError('NOT_FOUND', 'UNREGISTERED')) === 'gone');
check('FCM 400 UNREGISTERED → gone', classifyFcmResponse(400, fcmError('INVALID_ARGUMENT', 'UNREGISTERED')) === 'gone');
check('FCM 400 invalid token → gone', classifyFcmResponse(400, fcmError('INVALID_ARGUMENT', 'INVALID_ARGUMENT', 'The registration token is not a valid FCM registration token')) === 'gone');
check('FCM 400 token field violation → gone', classifyFcmResponse(400, fcmError('INVALID_ARGUMENT', 'INVALID_ARGUMENT', 'Invalid value', 'message.token')) === 'gone');
check('FCM 400 malformed message keeps the device', classifyFcmResponse(400, fcmError('INVALID_ARGUMENT', 'INVALID_ARGUMENT', 'Invalid value at message.android.ttl', 'message.android.ttl')) === 'error');
check('FCM 401 → auth', classifyFcmResponse(401, null) === 'auth');
check('FCM 403 / 429 / 503 keep the device', ['403', '429', '503'].every((s) => classifyFcmResponse(Number(s), fcmError('X', 'QUOTA_EXCEEDED')) === 'error'));

// deliver(): routing by kind, token caching, cleanup, missing credentials (fetch and D1 mocked).
const rows = [
  { id: 'w1', kind: 'web', endpoint: 'https://fcm.googleapis.com/fcm/send/w1', p256dh: ua.getPublicKey().toString('base64url'), auth: authSecret.toString('base64url') },
  { id: 'n1', kind: 'fcm', endpoint: 'token-ok', p256dh: '', auth: '' },
  { id: 'n2', kind: 'fcm', endpoint: 'token-dead', p256dh: '', auth: '' },
];
let deleted: unknown[] = [];
const db = {
  prepare: (sql: string) => ({
    bind: (...args: unknown[]) => ({
      all: async () => ({ results: rows.filter((r) => args.includes(r.id)) }),
      run: async () => {
        if (sql.startsWith('DELETE')) deleted.push(...args);
      },
    }),
  }),
} as unknown as D1Database;
const calls: { url: string; body: string }[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  calls.push({ url, body: String(init?.body ?? '') });
  if (url === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'ya29.test', expires_in: 3600 });
  if (url.startsWith('https://fcm.googleapis.com/v1/')) {
    const { message } = JSON.parse(String(init!.body));
    return message.token === 'token-ok' ? Response.json({ name: 'm/1' }) : Response.json(fcmError('NOT_FOUND', 'UNREGISTERED'), { status: 404 });
  }
  return new Response(null, { status: 201 }); // web push service
}) as typeof fetch;
let stored: AccessToken | null = null;
const cache: TokenCache = { get: async () => stored, put: async (t) => void (stored = t) };
const job: PushJob = { ids: [], payload: pushText('en', 'test'), ttl: 600, urgency: 'high' };
const env = { DB: db, VAPID_PRIVATE_JWK: jwk, FCM_SERVICE_ACCOUNT: saJson };
const r1 = await deliver(env, ['w1', 'n1', 'n2'], job, cache);
check('deliver: web + native sent, dead token failed', r1.sent === 2 && r1.failed === 1, JSON.stringify(r1));
check('deliver: dead token deleted', JSON.stringify(deleted) === '["n2"]', JSON.stringify(deleted));
check('deliver: OAuth grant is a JWT bearer assertion', new URLSearchParams(calls.find((c) => c.url.includes('oauth2'))?.body).get('grant_type') === 'urn:ietf:params:oauth:grant-type:jwt-bearer');
check('deliver: only the allowed hosts were called', calls.every((c) => ['oauth2.googleapis.com', 'fcm.googleapis.com'].includes(new URL(c.url).hostname)));
check('deliver: access token cached', stored?.token === 'ya29.test' && sliceSize(env, stored) === PUSH_SLICE && sliceSize(env, null) === PUSH_SLICE - 1);
calls.length = 0;
deleted = [];
await deliver(env, ['n1'], job, cache);
check('deliver: cached token reused (no second OAuth request)', calls.length === 1 && calls[0].url.includes('/messages:send'));
calls.length = 0;
const r3 = await deliver({ DB: db, VAPID_PRIVATE_JWK: jwk }, ['w1', 'n1'], job);
check('deliver: no FCM secret → native devices skipped and counted failed', r3.sent === 1 && r3.failed === 1 && calls.length === 1 && sliceSize({ DB: db }, null) === PUSH_SLICE);
calls.length = 0;
const r4 = await deliver({ DB: db, FCM_SERVICE_ACCOUNT: saJson }, ['w1', 'n1'], job, cache);
check('deliver: no VAPID key → web devices skipped and counted failed', r4.sent === 1 && r4.failed === 1 && calls.length === 1);
globalThis.fetch = realFetch;

console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
