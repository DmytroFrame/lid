import { DurableObject } from 'cloudflare:workers';
import solutions from '@lid/api/data/solutions.json';
import type { LiveCommand, LiveMessage, LivePerson, LivePhase, LiveState } from '@lid/shared/live';
import { pushText } from '@lid/shared/push';
import type { AccessToken } from './fcm';
import { deliver, pushConfigured, scheduledJobs, sliceSize, type PushEnv, type PushJob, type TokenCache } from './push';
import { vapidPublicKey } from './webpush';

type Env = PushEnv & { LIVE: DurableObjectNamespace<LiveRoom> };

/** Attached to each socket; survives hibernation. */
type Peer = (LivePerson & { role: 'student' | 'teacher' }) | null;

type Room = {
  phase: LivePhase;
  sessionId: string | null;
  teacher: LivePerson | null;
  qid: string | null;
  startedAt: number;
  votes: Record<string, number>;
  /** Name/emoji of everyone who voted, kept for the teacher's view and the D1 log. */
  voters: Record<string, LivePerson>;
  lastActivity: number;
};

const SOLUTIONS = solutions as Record<string, number>;
const IDLE: Room = { phase: 'idle', sessionId: null, teacher: null, qid: null, startedAt: 0, votes: {}, voters: {}, lastActivity: 0 };
/** A session nobody touched for this long is considered abandoned. */
const SESSION_TTL_MS = 3 * 60 * 60 * 1000;
/** Hard cap on open sockets (each costs memory and every broadcast fans out to all). */
const MAX_SOCKETS = 1000;
/** Votes arriving within this window go out as one broadcast instead of one each. */
const VOTE_BROADCAST_MS = 200;
/** A teacher restarting a session doesn't notify the class again within this time (per teacher). */
const LIVE_ALERT_COOLDOWN_MS = 20 * 60 * 1000;

async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * The single classroom of the app ("everyone online"). Sockets are accepted with the hibernation API, so
 * an idle room costs nothing; state lives in Durable Object storage because memory is lost on hibernation.
 */
export class LiveRoom extends DurableObject<Env> {
  private room: Room | null = null;
  private broadcastTimer: ReturnType<typeof setTimeout> | null = null;
  private accessToken: AccessToken | null | undefined;

  /** FCM access token: fetching one costs a subrequest, so it is kept (memory, then storage) until near expiry. */
  private fcmToken: TokenCache = {
    get: async () => (this.accessToken ??= (await this.ctx.storage.get<AccessToken>('fcmToken')) ?? null),
    put: async (t) => {
      this.accessToken = t;
      await (t ? this.ctx.storage.put('fcmToken', t) : this.ctx.storage.delete('fcmToken'));
    },
  };

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Keep-alive pings are answered by the runtime without waking the object (free, no CPU).
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  private async load(): Promise<Room> {
    if (!this.room) this.room = (await this.ctx.storage.get<Room>('room')) ?? { ...IDLE };
    if (this.room.phase !== 'idle' && Date.now() - this.room.lastActivity > SESSION_TTL_MS) this.room = { ...IDLE };
    return this.room;
  }

  private async save(room: Room) {
    room.lastActivity = Date.now();
    this.room = room;
    await this.ctx.storage.put('room', room);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    // Admin panel: force-end a session (reached only through the admin project's binding).
    if (url.pathname.endsWith('/admin/end') && request.method === 'POST') {
      await this.save({ ...IDLE });
      await this.broadcast();
      return Response.json({ ok: true });
    }
    // Notifications. These paths are reachable only through service bindings (the app's /api/live route
    // forwards WebSocket upgrades of its own path only).
    if (url.pathname === '/push/key') {
      if (!this.env.VAPID_PRIVATE_JWK) return Response.json({ error: 'push not configured' }, { status: 503 });
      return Response.json({ key: vapidPublicKey(this.env.VAPID_PRIVATE_JWK) });
    }
    if (url.pathname === '/admin/push' && request.method === 'POST') {
      if (!pushConfigured(this.env)) return Response.json({ error: 'push not configured' }, { status: 503 });
      const { ids, payload, logId } = await request.json<Pick<PushJob, 'ids' | 'payload' | 'logId'>>();
      await this.enqueue([{ ids, payload, logId, ttl: 24 * 3600, urgency: 'normal' }]);
      return Response.json({ ok: true });
    }
    if (url.pathname === '/push/enqueue' && request.method === 'POST') {
      await this.enqueue(await request.json<PushJob[]>());
      return Response.json({ ok: true });
    }
    if (url.pathname.endsWith('/admin/state')) {
      const room = await this.load();
      return Response.json({ phase: room.phase, teacher: room.teacher, qid: room.qid, online: this.authed().length, sessionId: room.sessionId });
    }
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
    if (this.ctx.getWebSockets().length >= MAX_SOCKETS) return new Response('room full', { status: 503 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(null satisfies Peer);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== 'string' || raw.length > 2000) return;
    let cmd: LiveCommand;
    try {
      cmd = JSON.parse(raw) as LiveCommand;
    } catch {
      return;
    }
    const peer = ws.deserializeAttachment() as Peer;

    if (cmd.t === 'hello') {
      if (peer) return; // already authenticated: don't let repeated hellos turn into D1 queries
      const person = await this.authenticate(cmd.token);
      if (!person) {
        this.send(ws, { t: 'error', error: 'unauthorized' });
        ws.close(4001, 'unauthorized');
        return;
      }
      ws.serializeAttachment(person);
      await this.broadcast(); // everyone's online count changed
      return;
    }
    if (!peer) {
      ws.close(4001, 'unauthorized'); // anything but hello before authenticating
      return;
    }

    const room = await this.load();
    const teacherCmd = cmd.t === 'start' || cmd.t === 'ask' || cmd.t === 'close' || cmd.t === 'next' || cmd.t === 'end';
    if (teacherCmd && peer.role !== 'teacher') {
      this.send(ws, { t: 'error', error: 'forbidden' });
      return;
    }

    switch (cmd.t) {
      case 'vote':
        if (room.phase !== 'question' || !Number.isInteger(cmd.choice) || cmd.choice < 0 || cmd.choice > 3) return;
        if (room.votes[peer.id] === cmd.choice) return; // repeated tap: nothing changed
        room.votes[peer.id] = cmd.choice;
        room.voters[peer.id] = { id: peer.id, name: peer.name, emoji: peer.emoji, color: peer.color };
        await this.save(room);
        // A class voting at once would otherwise trigger one fan-out per vote.
        this.broadcastTimer ??= setTimeout(() => {
          this.broadcastTimer = null;
          void this.broadcast();
        }, VOTE_BROADCAST_MS);
        return;
      case 'start':
        if (room.phase !== 'idle' && room.teacher && room.teacher.id !== peer.id) {
          // Another teacher's session is running; taking over is allowed but explicit (they must end it first).
          this.send(ws, { t: 'error', error: 'busy' });
          return;
        }
        Object.assign(room, { ...IDLE, phase: 'waiting', sessionId: crypto.randomUUID(), teacher: this.person(peer) });
        this.ctx.waitUntil(this.alertClass(room.teacher!));
        break;
      case 'ask':
        if (room.phase === 'idle' || !(cmd.qid in SOLUTIONS)) return;
        Object.assign(room, { phase: 'question', qid: cmd.qid, startedAt: Date.now(), votes: {}, voters: {}, teacher: this.person(peer) });
        break;
      case 'close':
        if (room.phase !== 'question') return;
        room.phase = 'results';
        await this.logRound(room);
        break;
      case 'next':
        if (room.phase === 'idle') return;
        Object.assign(room, { phase: 'waiting', qid: null, votes: {}, voters: {} });
        break;
      case 'end':
        if (room.phase === 'question') await this.logRound(room);
        Object.assign(room, { ...IDLE });
        break;
      default:
        return;
    }
    await this.save(room);
    await this.broadcast();
  }

  async webSocketClose(ws: WebSocket) {
    ws.close();
    await this.broadcast();
  }

  async webSocketError() {
    await this.broadcast();
  }

  /** Pushes "live test started" to subscribed students who are not in the app right now. */
  private async alertClass(teacher: LivePerson) {
    if (!pushConfigured(this.env)) return;
    const key = `liveAlert:${teacher.id}`;
    if (Date.now() - ((await this.ctx.storage.get<number>(key)) ?? 0) < LIVE_ALERT_COOLDOWN_MS) return;
    await this.ctx.storage.put(key, Date.now());
    const online = new Set(this.authed().map((ws) => (ws.deserializeAttachment() as NonNullable<Peer>).id));
    const { results } = await this.env.DB.prepare(
      'SELECT s.id, s.user_id, s.lang FROM push_subs s JOIN users u ON u.id = s.user_id WHERE s.live_alerts = 1 AND u.banned = 0 AND s.user_id != ?',
    )
      .bind(teacher.id)
      .all<{ id: string; user_id: string; lang: string }>();
    const byLang = new Map<string, string[]>();
    for (const r of results) if (!online.has(r.user_id)) byLang.set(r.lang, [...(byLang.get(r.lang) ?? []), r.id]);
    const queued = [...byLang.values()].reduce((n, ids) => n + ids.length, 0);
    if (!queued) return;
    const logId = crypto.randomUUID();
    const en = pushText('en', 'live', { name: teacher.name });
    await this.env.DB.prepare('INSERT INTO push_log (id, ts, kind, title, body, audience, queued) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(logId, Date.now(), 'live', en.title, en.body, 'offline', queued)
      .run();
    // Short TTL and high urgency: an alert for a test that already ended is useless.
    await this.enqueue(
      [...byLang].map(([lang, ids]) => ({ ids, payload: pushText(lang, 'live', { name: teacher.name }), ttl: 1800, urgency: 'high' as const, logId })),
    );
  }

  /** Adds jobs to the persistent delivery queue; the alarm sends them slice by slice. */
  private async enqueue(jobs: PushJob[]) {
    const queue = [...((await this.ctx.storage.get<PushJob[]>('pushq')) ?? []), ...jobs.filter((j) => j.ids.length)];
    await this.ctx.storage.put('pushq', queue);
    if (queue.length && !(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now());
  }

  async alarm() {
    const queue = (await this.ctx.storage.get<PushJob[]>('pushq')) ?? [];
    const job = queue[0];
    if (!job) return;
    const slice = job.ids.splice(0, sliceSize(this.env, await this.fcmToken.get()));
    if (!job.ids.length) queue.shift();
    await this.ctx.storage.put('pushq', queue);
    const { sent, failed } = await deliver(this.env, slice, job, this.fcmToken);
    if (job.logId) {
      await this.env.DB.prepare('UPDATE push_log SET sent = sent + ?, failed = failed + ? WHERE id = ?').bind(sent, failed, job.logId).run();
    }
    if (queue.length) await this.ctx.storage.setAlarm(Date.now() + 250);
  }

  private person(p: NonNullable<Peer>): LivePerson {
    return { id: p.id, name: p.name, emoji: p.emoji, color: p.color };
  }

  /** Same credentials as the REST API: "<userId>.<secret>", checked against the stored SHA-256. */
  private async authenticate(token: unknown): Promise<Peer> {
    if (typeof token !== 'string' || token.length > 130) return null;
    const [id, secret] = token.split('.');
    if (!id || !secret) return null;
    const row = await this.env.DB.prepare('SELECT id, name, emoji, color, role, banned, token_hash FROM users WHERE id = ?')
      .bind(id)
      .first<{ id: string; name: string; emoji: string; color: number; role: 'student' | 'teacher'; banned: number; token_hash: string }>();
    if (!row || row.banned || row.token_hash !== (await sha256(secret))) return null;
    return { id: row.id, name: row.name, emoji: row.emoji, color: row.color, role: row.role };
  }

  private async logRound(room: Room) {
    if (!room.sessionId || !room.qid || !room.teacher) return;
    await this.env.DB.prepare(
      'INSERT INTO live_rounds (id, session_id, teacher_id, qid, started_at, closed_at, votes) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(crypto.randomUUID(), room.sessionId, room.teacher.id, room.qid, room.startedAt, Date.now(), JSON.stringify(room.votes))
      .run();
  }

  private authed() {
    return this.ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN && ws.deserializeAttachment());
  }

  private send(ws: WebSocket, msg: LiveMessage) {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      /* socket already gone */
    }
  }

  /** Sends every participant its own view (students don't see counts or the solution before the results). */
  private async broadcast() {
    // After hibernation the in-memory copy is gone; always read the persisted room.
    const room = await this.load();
    const sockets = this.authed();
    const counts = [0, 0, 0, 0];
    for (const v of Object.values(room.votes)) counts[v]++;
    const correct = room.qid ? SOLUTIONS[room.qid] : null;
    for (const ws of sockets) {
      const peer = ws.deserializeAttachment() as NonNullable<Peer>;
      const teacher = peer.role === 'teacher';
      const revealed = teacher || room.phase === 'results';
      const state: LiveState = {
        phase: room.phase,
        online: sockets.length,
        teacher: room.teacher,
        qid: room.phase === 'question' || room.phase === 'results' ? room.qid : null,
        answered: Object.keys(room.votes).length,
        myVote: room.votes[peer.id] ?? null,
        correct: revealed ? correct : null,
        counts: revealed ? counts : null,
        voters: teacher ? Object.entries(room.votes).map(([id, choice]) => ({ ...room.voters[id], choice })) : null,
        canTeach: teacher,
      };
      this.send(ws, { t: 'state', state });
    }
  }
}

export default {
  fetch: () => new Response('not found', { status: 404 }),
  /** Every 15 minutes: daily reminders and streak alerts that are due in each device's local time. */
  async scheduled(_event, env, ctx) {
    if (!pushConfigured(env)) return;
    const jobs = await scheduledJobs(env);
    if (!jobs.length) return;
    const room = env.LIVE.get(env.LIVE.idFromName('global'));
    ctx.waitUntil(room.fetch('https://live/push/enqueue', { method: 'POST', body: JSON.stringify(jobs) }));
  },
} satisfies ExportedHandler<Env>;
