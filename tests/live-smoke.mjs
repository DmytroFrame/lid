// End-to-end check of the live test and the admin API against a running local stack (npm run dev:api).
// Usage: node tests/live-smoke.mjs [app-url] [admin-url] [admin-password]
import { createECDH, randomBytes, randomUUID } from 'node:crypto';

const APP = process.argv[2] ?? 'http://localhost:8788';
const ADMIN = process.argv[3] ?? 'http://localhost:8789';
const PASSWORD = process.argv[4] ?? 'local-admin-password';
let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : `  ${detail}`}`);
  if (!ok) failed++;
};
const json = async (url, init = {}) => {
  const res = await fetch(url, { ...init, headers: { 'content-type': 'application/json', ...init.headers } });
  return { status: res.status, body: await res.json().catch(() => null) };
};

async function register(name) {
  const id = randomUUID();
  const secret = randomBytes(32).toString('base64url');
  await json(`${APP}/api/users`, { method: 'POST', body: JSON.stringify({ id, secret, name, emoji: '🦊', color: 0 }) });
  return { id, token: `${id}.${secret}`, name };
}

/** A WebSocket participant that remembers the latest state it received. */
function join(user) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`${APP.replace('http', 'ws')}/api/live`);
    const p = { ws, state: null, errors: [], send: (m) => ws.send(JSON.stringify(m)) };
    p.next = (pred, ms = 3000) =>
      new Promise((ok, fail) => {
        const t0 = Date.now();
        const tick = () => (p.state && pred(p.state) ? ok(p.state) : Date.now() - t0 > ms ? fail(new Error(`timeout ${user.name}: ${JSON.stringify(p.state)}`)) : setTimeout(tick, 30));
        tick();
      });
    ws.onmessage = (e) => {
      if (e.data === 'pong') return;
      const m = JSON.parse(e.data);
      if (m.t === 'state') p.state = m.state;
      else p.errors.push(m.error);
    };
    ws.onopen = () => {
      p.send({ t: 'hello', token: user.token });
      resolve(p);
    };
  });
}

const teacher = await register('Lehrer');
const s1 = await register('Anna');
const s2 = await register('Boris');
const banned = await register('Spam');
const offline = await register('Clara');

/** Subscribes with a well-formed but fake FCM endpoint: delivery fails at the push service, which is fine here. */
const subscribe = (user) =>
  json(`${APP}/api/push`, {
    method: 'PUT',
    headers: { authorization: `Bearer ${user.token}` },
    body: JSON.stringify({
      endpoint: `https://fcm.googleapis.com/fcm/send/${randomUUID()}`,
      // A real P-256 key so encryption runs for real; only the push service rejects the made-up endpoint.
      keys: { p256dh: createECDH('prime256v1').generateKeys().toString('base64url'), auth: randomBytes(16).toString('base64url') },
      tz: 'Europe/Berlin',
      lang: 'de',
      remindAt: null,
      streakAlerts: false,
      liveAlerts: true,
    }),
  });
check('offline student subscribes to live alerts', (await subscribe(offline)).status === 200);
check('online student subscribes too', (await subscribe(s1)).status === 200);
// The native app of the offline student. Without FCM_SERVICE_ACCOUNT locally, delivery is skipped (counted as failed).
const nativeSub = await json(`${APP}/api/push/native`, {
  method: 'PUT',
  headers: { authorization: `Bearer ${offline.token}` },
  body: JSON.stringify({
    token: `${randomBytes(16).toString('base64url')}:APA91b${randomBytes(110).toString('base64url')}`,
    platform: 'android',
    tz: 'Europe/Berlin',
    lang: 'de',
    remindAt: null,
    streakAlerts: false,
    liveAlerts: true,
  }),
});
check('offline student registers the native app too', nativeSub.status === 200, JSON.stringify(nativeSub));

const login = await json(`${ADMIN}/api/login`, { method: 'POST', body: JSON.stringify({ password: PASSWORD }) });
check('admin login', login.status === 200 && login.body.token, JSON.stringify(login));
const wrong = await json(`${ADMIN}/api/login`, { method: 'POST', body: JSON.stringify({ password: 'nope' }) });
check('admin wrong password → 401', wrong.status === 401);
const auth = { authorization: `Bearer ${login.body.token}` };
check('admin API without token → 401', (await json(`${ADMIN}/api/users`)).status === 401);
check('make teacher', (await json(`${ADMIN}/api/users/${teacher.id}`, { method: 'PATCH', headers: auth, body: JSON.stringify({ role: 'teacher' }) })).status === 200);
check('ban user', (await json(`${ADMIN}/api/users/${banned.id}`, { method: 'PATCH', headers: auth, body: JSON.stringify({ banned: true }) })).status === 200);
check('role visible in /me', (await json(`${APP}/api/me`, { headers: { authorization: `Bearer ${teacher.token}` } })).body.role === 'teacher');

const T = await join(teacher);
const A = await join(s1);
const B = await join(s2);
await T.next((s) => s.canTeach);
check('teacher gets canTeach, students do not', T.state.canTeach && (await A.next(() => true)) && !A.state.canTeach);

A.send({ t: 'start' });
await new Promise((r) => setTimeout(r, 300));
check('student cannot start a test', A.errors.includes('forbidden'), JSON.stringify(A.errors));

T.send({ t: 'start' });
await A.next((s) => s.phase === 'waiting');
check('students see waiting screen', B.state?.phase === 'waiting' || (await B.next((s) => s.phase === 'waiting')).phase === 'waiting');
check('online count', T.state.online >= 3, T.state.online);

T.send({ t: 'ask', qid: '296' });
const q = await A.next((s) => s.phase === 'question');
check('question pushed to students', q.qid === '296');
check('students do not see solution or counts', q.correct === null && q.counts === null);
A.send({ t: 'vote', choice: 0 });
B.send({ t: 'vote', choice: 3 });
B.send({ t: 'vote', choice: 2 }); // changes mind
const tv = await T.next((s) => s.answered === 2);
check('teacher sees live counts', JSON.stringify(tv.counts) === '[1,0,1,0]', JSON.stringify(tv.counts));
check('teacher sees voters', tv.voters.map((v) => v.name).sort().join() === 'Anna,Boris');

T.send({ t: 'close' });
const ra = await A.next((s) => s.phase === 'results');
const rb = await B.next((s) => s.phase === 'results');
check('results reveal correct answer (Italien)', ra.correct === 0 && ra.myVote === 0 && rb.myVote === 2);
check('students see distribution after closing', JSON.stringify(ra.counts) === '[1,0,1,0]');

T.send({ t: 'next' });
await A.next((s) => s.phase === 'waiting');
T.send({ t: 'end' });
await A.next((s) => s.phase === 'idle');
check('end returns everyone to idle', true);

const Z = await join(banned);
await new Promise((r) => setTimeout(r, 400));
check('banned user is rejected', Z.errors.includes('unauthorized') && !Z.state, JSON.stringify(Z.errors));

/** Waits until the room's alarm has tried every device of a logged push (fake endpoints fail at FCM). */
async function attempted(match) {
  for (let i = 0; i < 40; i++) {
    const entry = (await json(`${ADMIN}/api/push`, { headers: auth })).body.log.find(match);
    if (entry && entry.sent + entry.failed === entry.queued) return entry;
    await new Promise((r) => setTimeout(r, 250));
  }
}
const liveAlert = await attempted((l) => l.kind === 'live');
check('live alert sent to the offline subscriber only (browser + native app)', liveAlert?.queued === 2, JSON.stringify(liveAlert));
const stats = (await json(`${ADMIN}/api/push`, { headers: auth })).body.stats;
// FCM answers 404/410 for the made-up endpoint, and the worker drops such subscriptions. The native device is
// kept: without credentials it was never sent to.
check('subscription rejected by the push service is removed', stats.devices === 2 && stats.web === 1 && stats.android === 1 && stats.ios === 0, JSON.stringify(stats));
check('broadcast validation', (await json(`${ADMIN}/api/push/broadcast`, { method: 'POST', headers: auth, body: JSON.stringify({ title: '', body: 'x', audience: 'all' }) })).status === 400);
const bc = await json(`${ADMIN}/api/push/broadcast`, { method: 'POST', headers: auth, body: JSON.stringify({ title: 'Morgen Test', body: 'Bitte pünktlich sein', audience: [offline.id, s1.id] }) });
check('broadcast queued for subscribed devices (web and native)', bc.status === 200 && bc.body.queued === 2, JSON.stringify(bc));
check('broadcast delivery attempted', !!(await attempted((l) => l.kind === 'broadcast' && l.title === 'Morgen Test')));
check('admin delete subscribed user', (await json(`${ADMIN}/api/users/${offline.id}`, { method: 'DELETE', headers: auth })).status === 200);

const live = await json(`${ADMIN}/api/live`, { headers: auth });
const round = live.body.rounds.find((r) => r.qid === '296');
check('round logged for admin', round && JSON.stringify(round.counts) === '[1,0,1,0]' && round.voters.length === 2, JSON.stringify(live.body.rounds?.[0]));
const overview = await json(`${ADMIN}/api/overview`, { headers: auth });
check('admin overview', overview.status === 200 && overview.body.users.users >= 4 && overview.body.users.teachers >= 1, JSON.stringify(overview.body?.users));
const users = await json(`${ADMIN}/api/users`, { headers: auth });
check('admin users list', users.body.some((u) => u.id === teacher.id && u.role === 'teacher'));
const lb = await json(`${APP}/api/leaderboard?period=all&me=${banned.id}`);
check('banned user hidden from leaderboard', lb.body.me === null);
check('admin delete user', (await json(`${ADMIN}/api/users/${banned.id}`, { method: 'DELETE', headers: auth })).status === 200);

for (const p of [T, A, B, Z]) p.ws.close();
console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
