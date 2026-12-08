// End-to-end API checks, including regressions for every security issue fixed so far.
// Usage: node tests/api-smoke.mjs [base-url] [--rate-limit]
//   --rate-limit also exhausts the sign-up limit (10/h per IP), so only use it against a fresh local DB.
import { randomBytes, randomUUID } from 'node:crypto';

const base = (process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:8788').replace(/\/$/, '');
const api = `${base}/api`;
const today = new Date().toISOString().slice(0, 10);
let failed = 0;

function check(name, ok, detail = '') {
  console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : `  ${detail}`}`);
  if (!ok) failed++;
}

async function call(path, { method = 'GET', body, token, raw } = {}) {
  const res = await fetch(api + path, {
    method,
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: raw ?? (body ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, json };
}

async function register(extra = {}) {
  const id = randomUUID();
  const secret = randomBytes(32).toString('base64url');
  const res = await call('/users', { method: 'POST', body: { id, secret, name: 'Tester', emoji: '🦊', color: 0, ...extra } });
  return { id, secret, token: `${id}.${secret}`, res };
}

const answers = (prefix, qids, choice = (q) => 0, day = today) =>
  qids.map((qid, i) => ({ id: `${prefix}${i}`, qid, choice: choice(qid), day, ts: Date.now() + i }));

// --- accounts
const a = await register();
check('register', a.res.status === 201, JSON.stringify(a.res.json));
check('register same id again → 409', (await call('/users', { method: 'POST', body: { id: a.id, secret: a.secret, name: 'X y', emoji: '🦊', color: 0 } })).status === 409);
for (const emoji of ['🇺🇦', '👨‍👩‍👧', '👍🏽']) check(`emoji ${emoji} accepted`, (await register({ emoji })).res.status === 201);
for (const emoji of ['🦊🦊', 'ab', '']) check(`emoji ${JSON.stringify(emoji)} rejected`, (await register({ emoji })).res.status === 400);
const bidi = await register({ name: '‮nimdA' });
check('bidi override stripped from name', (await call('/me', { token: bidi.token })).json.name === 'nimdA');
check('wrong secret → 401', (await call('/me', { token: `${a.id}.${'x'.repeat(43)}` })).status === 401);
check('malformed token → 401', (await call('/me', { token: 'a.b.c' })).status === 401);

// --- answers
const qids = Array.from({ length: 160 }, (_, i) => String(i + 1));
await Promise.all([0, 1, 2, 3].map((k) => call('/answers', { method: 'POST', token: a.token, body: { answers: answers(`p${k}-`, qids.slice(k * 40, k * 40 + 40)) } })));
let me = (await call(`/me?day=${today}`, { token: a.token })).json;
check('4 concurrent batches all counted (no lost update)', me.total === 160, `total=${me.total}`);
const repeat = await call('/answers', { method: 'POST', token: a.token, body: { answers: Array.from({ length: 50 }, (_, i) => ({ id: `r${i}`, qid: '1', choice: 3, day: today, ts: Date.now() + i })) } });
check('repeats of an answered question do not count for leaderboard', repeat.json.user?.total === 160, JSON.stringify(repeat.json.user));
check('duplicate id inside batch is not an error', (await call('/answers', { method: 'POST', token: a.token, body: { answers: [...answers('d', ['200']), ...answers('d', ['201'])] } })).status === 200);
check('prototype key as question id rejected', (await call('/answers', { method: 'POST', token: a.token, body: { answers: answers('z', ['constructor']) } })).status === 400);
const old = await call('/answers', { method: 'POST', token: a.token, body: { answers: answers('o', ['5'], () => 0, '2020-01-01') } });
check('answers outside the day window are dropped, batch still ok', old.status === 200 && old.json.accepted === 0);
check('oversized body → 413', (await call('/answers', { method: 'POST', token: a.token, raw: JSON.stringify({ answers: [], pad: 'x'.repeat(40_000) }) })).status === 413);

// --- leaderboard
const lb = (await call(`/leaderboard?period=all&day=${today}&me=${a.id}`)).json;
check('leaderboard returns me with a rank', lb.me?.rank >= 1, JSON.stringify(lb.me));
check('leaderboard week works', (await call(`/leaderboard?period=week&day=${today}`)).status === 200);
check('leaderboard rejects bad me', (await call('/leaderboard?me=not-a-uuid')).status === 400);

// --- progress, exams, cards
check('exam saved with server-computed score', (await call('/exams', { method: 'POST', token: a.token, body: { id: 'e1', ts: Date.now(), durationS: 60, answers: [{ qid: '1', choice: 3 }, { qid: '2', choice: 1 }] } })).json.score === 1);
await call('/cards', { method: 'POST', token: a.token, body: { cards: [{ qid: '5', box: 5, due: 1, updated: 4102444800000 }] } });
await call('/cards', { method: 'POST', token: a.token, body: { cards: [{ qid: '5', box: 0, due: 1, updated: Date.now() + 10 }] } });
const progress = (await call('/progress', { token: a.token })).json;
check('future-clock card does not lock later updates', progress.cards?.['5']?.box === 0, JSON.stringify(progress.cards?.['5']));
check('progress rebuilt from answers', Object.keys(progress.progress ?? {}).length >= 160 && progress.progress['1'].lastOk === true);
check('exam history returned', progress.exams?.[0]?.score === 1 && progress.exams[0].wrong[0] === '2');

// --- AI endpoints (input validation; generation itself needs Workers AI)
check('translate: word not in question → 400', (await call('/translate?to=uk&qid=1&w=hack')).status === 400);
check('translate: prototype qid → 400', (await call('/translate?to=uk&qid=constructor&w=Mai')).status === 400);
check('translate: unknown language → 400', (await call('/translate?to=xx&qid=1&w=Mai')).status === 400);
const tr = await call('/translate?to=uk&qid=1&w=Mai');
check('translate: valid word → 200 (or 503 without AI locally)', [200, 503].includes(tr.status), JSON.stringify(tr.json));
check('hint: prototype qid → 400', (await call('/hint/uk/__proto__')).status === 400);

// --- push notifications (sending needs a real browser; here: subscription handling and validation)
const fakeKeys = { p256dh: `B${randomBytes(64).toString('base64url')}`.slice(0, 87), auth: randomBytes(16).toString('base64url') };
const sub = (extra = {}) => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/${randomUUID()}`,
  keys: fakeKeys,
  tz: 'Europe/Berlin',
  lang: 'uk',
  remindAt: 1080,
  streakAlerts: true,
  liveAlerts: true,
  ...extra,
});
const key = await call('/push/key');
check('push: public key (or 503 when not configured)', (key.status === 200 && key.json.key.length === 87) || key.status === 503, JSON.stringify(key));
check('push: subscribe needs auth', (await call('/push', { method: 'PUT', body: sub() })).status === 401);
check('push: non-push-service endpoint → 400', (await call('/push', { method: 'PUT', token: a.token, body: sub({ endpoint: 'https://evil.example.com/x' }) })).status === 400);
check('push: internal URL → 400', (await call('/push', { method: 'PUT', token: a.token, body: sub({ endpoint: 'http://localhost:8788/api/admin' }) })).status === 400);
check('push: bad time zone → 400', (await call('/push', { method: 'PUT', token: a.token, body: sub({ tz: 'Mars/Olympus' }) })).status === 400);
check('push: bad reminder time → 400', (await call('/push', { method: 'PUT', token: a.token, body: sub({ remindAt: 5000 }) })).status === 400);
const mine = sub();
check('push: subscribe', (await call('/push', { method: 'PUT', token: a.token, body: mine })).status === 200);
check('push: update preferences', (await call('/push', { method: 'PUT', token: a.token, body: { ...mine, remindAt: null, lang: 'de' } })).status === 200);
check('push: test notification for unknown device → 404', (await call('/push/test', { method: 'POST', token: a.token, body: { endpoint: sub().endpoint } })).status === 404);
check('push: unsubscribe', (await call('/push', { method: 'DELETE', token: a.token, body: { endpoint: mine.endpoint } })).status === 200);
check('push: subscribe again (removed with the account below)', (await call('/push', { method: 'PUT', token: a.token, body: sub() })).status === 200);

// Native app (FCM token). Delivery is skipped locally without FCM_SERVICE_ACCOUNT; the test endpoint still queues.
const fcmToken = () => `${randomBytes(16).toString('base64url')}:APA91b${randomBytes(110).toString('base64url')}`;
const native = (extra = {}) => ({ token: fcmToken(), platform: 'android', tz: 'Europe/Berlin', lang: 'uk', remindAt: 1080, streakAlerts: true, liveAlerts: true, ...extra });
const nput = (body, token = a.token) => call('/push/native', { method: 'PUT', token, body });
check('native: register needs auth', (await nput(native(), null)).status === 401);
check('native: short token → 400', (await nput(native({ token: 'abc:def' }))).status === 400);
check('native: token with URL characters → 400', (await nput(native({ token: `https://evil.example.com/${'x'.repeat(120)}` }))).status === 400);
check('native: oversized token → 400', (await nput(native({ token: 'a'.repeat(4097) }))).status === 400);
check('native: unknown platform → 400', (await nput(native({ platform: 'web' }))).status === 400);
check('native: bad time zone → 400', (await nput(native({ tz: 'Mars/Olympus' }))).status === 400);
check('native: missing settings → 400', (await nput({ token: fcmToken(), platform: 'ios' })).status === 400);
const phone = native({ platform: 'ios' });
check('native: register', (await nput(phone)).status === 200);
check('native: update settings (same token → same row)', (await nput({ ...phone, remindAt: null, lang: 'de', liveAlerts: false })).status === 200);
check('native: test notification for this device', (await call('/push/test', { method: 'POST', token: a.token, body: { token: phone.token } })).status === 200);
check('native: test body must be a valid token', (await call('/push/test', { method: 'POST', token: a.token, body: { token: 'x' } })).status === 400);
// Five devices per account, web and native together: five newer registrations push the phone out.
for (let i = 0; i < 5; i++) await nput(native());
check('native: device cap keeps the five newest', (await call('/push/test', { method: 'POST', token: a.token, body: { token: phone.token } })).status === 404);
const tablet = native();
await nput(tablet);
check('native: delete validation', (await call('/push/native', { method: 'DELETE', token: a.token, body: { token: 'nope' } })).status === 400);
check('native: unregister', (await call('/push/native', { method: 'DELETE', token: a.token, body: { token: tablet.token } })).status === 200);
check('native: test after unregister → 404', (await call('/push/test', { method: 'POST', token: a.token, body: { token: tablet.token } })).status === 404);

// --- account deletion
check('delete account', (await call('/me', { method: 'DELETE', token: a.token })).status === 200);
check('deleted account cannot authenticate', (await call('/me', { token: a.token })).status === 401);

if (process.argv.includes('--rate-limit')) {
  let limited = false;
  for (let i = 0; i < 15 && !limited; i++) limited = (await register()).res.status === 429;
  check('sign-up rate limit kicks in', limited);
}

console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
