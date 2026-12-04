// Unit checks for notifications: scheduling rules and Web Push encryption (decrypted per RFC 8291).
// Run: npx tsx tests/push-unit.ts
import { createDecipheriv, createECDH, createHmac, randomBytes } from 'node:crypto';
import { duePush, isPushEndpoint, localClock, pushText, type ScheduleState } from '../packages/shared/src/push';
import { buildPushRequest, vapidPublicKey } from '../apps/live/src/webpush';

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

console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
