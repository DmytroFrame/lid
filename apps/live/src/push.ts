import { duePush, localClock, pushText, type PushPayload } from '@lid/shared/push';
import { buildFcmRequest, classifyFcmResponse, fcmMessage, fetchAccessToken, isFresh, parseServiceAccount, type AccessToken } from './fcm';
import { buildPushRequest } from './webpush';

export type PushEnv = { DB: D1Database; VAPID_PRIVATE_JWK?: string; FCM_SERVICE_ACCOUNT?: string; APP_URL?: string };

/** Either channel configured: without any, nothing is queued at all. */
export const pushConfigured = (env: PushEnv) => !!(env.VAPID_PRIVATE_JWK || env.FCM_SERVICE_ACCOUNT);

/** A batch of devices that get the same message. Big jobs are delivered in slices (see LiveRoom.alarm). */
export type PushJob = { ids: string[]; payload: PushPayload; ttl: number; urgency: 'normal' | 'high'; logId?: string };

/**
 * Outgoing requests per invocation. The Workers Free plan allows 50 per invocation, so a slice stays below
 * that and the next slice runs in a fresh alarm invocation. Fetching a new FCM access token costs one of them
 * (see sliceSize).
 */
export const PUSH_SLICE = 40;

/** Devices to take for the next slice: one fewer when the FCM access token must be fetched first. */
export function sliceSize(env: PushEnv, cached: AccessToken | null | undefined, now = Date.now()): number {
  const sa = parseServiceAccount(env.FCM_SERVICE_ACCOUNT);
  return sa && !isFresh(cached, sa, now) ? PUSH_SLICE - 1 : PUSH_SLICE;
}

/** Where the FCM access token lives between slices (the Durable Object's memory and storage). */
export type TokenCache = { get(): Promise<AccessToken | null | undefined>; put(t: AccessToken | null): Promise<void> };

type SubRow = { id: string; kind: 'web' | 'fcm'; endpoint: string; p256dh: string; auth: string };

/** Missing credentials are reported once per isolate, not once per device. */
const warned = new Set<string>();
const warnOnce = (what: string) => {
  if (warned.has(what)) return;
  warned.add(what);
  console.warn(`push: ${what} not configured, skipping those devices`);
};

/**
 * Sends one slice, routing each device to Web Push or FCM. Subscriptions the push service reports as gone
 * (web 404/410, FCM unregistered or invalid token) are deleted. Devices whose channel has no credentials
 * count as failed.
 */
export async function deliver(env: PushEnv, ids: string[], job: PushJob, cache?: TokenCache): Promise<{ sent: number; failed: number }> {
  if (!ids.length) return { sent: 0, failed: 0 };
  const { results } = await env.DB.prepare(
    `SELECT id, kind, endpoint, p256dh, auth FROM push_subs WHERE id IN (${ids.map(() => '?').join(',')})`,
  )
    .bind(...ids)
    .all<SubRow>();
  const web = results.filter((s) => s.kind !== 'fcm');
  const native = results.filter((s) => s.kind === 'fcm');
  if (web.length && !env.VAPID_PRIVATE_JWK) warnOnce('VAPID_PRIVATE_JWK');
  const gone: string[] = [];
  const outcomes = (
    await Promise.all([
      Promise.allSettled(env.VAPID_PRIVATE_JWK ? web.map((s) => sendWeb(env, s, job, gone)) : []),
      native.length ? sendNative(env, native, job, gone, cache) : [],
    ])
  ).flat();
  for (const o of outcomes) if (o.status === 'rejected') console.warn('push failed:', String(o.reason));
  if (gone.length) await env.DB.prepare(`DELETE FROM push_subs WHERE id IN (${gone.map(() => '?').join(',')})`).bind(...gone).run();
  const sent = outcomes.filter((o) => o.status === 'fulfilled').length;
  return { sent, failed: ids.length - sent };
}

async function sendWeb(env: PushEnv, s: SubRow, job: PushJob, gone: string[]) {
  const { endpoint, init } = await buildPushRequest({
    privateJwk: env.VAPID_PRIVATE_JWK!,
    subscription: s,
    payload: job.payload,
    // Push services want a contact; the app URL avoids publishing anyone's e-mail address.
    contact: env.APP_URL ?? 'https://lid-dframe.pages.dev',
    ttl: job.ttl,
    urgency: job.urgency,
    topic: job.payload.tag.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32),
  });
  const res = await fetch(endpoint, init);
  if (res.status === 404 || res.status === 410) gone.push(s.id);
  if (!res.ok) throw new Error(`push service answered ${res.status}`);
}

/** One outcome per device; with no usable service account or access token there are none (all count as failed). */
async function sendNative(
  env: PushEnv,
  subs: SubRow[],
  job: PushJob,
  gone: string[],
  cache?: TokenCache,
): Promise<PromiseSettledResult<void>[]> {
  const sa = parseServiceAccount(env.FCM_SERVICE_ACCOUNT);
  if (!sa) {
    warnOnce(env.FCM_SERVICE_ACCOUNT ? 'FCM_SERVICE_ACCOUNT (invalid JSON)' : 'FCM_SERVICE_ACCOUNT');
    return [];
  }
  let access = await cache?.get();
  if (!isFresh(access, sa)) {
    try {
      access = await fetchAccessToken(sa);
      await cache?.put(access);
    } catch (e) {
      console.warn('push: FCM access token failed:', String(e));
      return [];
    }
  }
  const { token } = access!;
  return Promise.allSettled(
    subs.map(async (s) => {
      const { url, init } = buildFcmRequest(sa.project_id, token, fcmMessage(s.endpoint, job.payload, job));
      const res = await fetch(url, init);
      if (res.ok) return;
      const verdict = classifyFcmResponse(res.status, await res.json().catch(() => null));
      if (verdict === 'gone') gone.push(s.id);
      // A rejected access token (revoked key): fetch a new one for the next slice.
      if (verdict === 'auth') await cache?.put(null);
      throw new Error(`FCM answered ${res.status}`);
    }),
  );
}

type DueRow = {
  id: string;
  tz: string;
  lang: string;
  remind_at: number | null;
  streak_alerts: number;
  sent_daily: string | null;
  sent_streak1: string | null;
  sent_streak2: string | null;
  streak: number;
  streak_day: string | null;
};

const SENT_COLUMN = { daily: 'sent_daily', streak1: 'sent_streak1', streak2: 'sent_streak2' } as const;

/**
 * Cron (every 15 minutes): finds devices whose reminder or streak alert is due in their local time, marks
 * them as sent for today and returns the jobs to queue. Marking first means a failed delivery is not
 * retried, which is the right trade-off for reminders.
 */
export async function scheduledJobs(env: PushEnv, now = Date.now()): Promise<PushJob[]> {
  const { results } = await env.DB.prepare(
    `SELECT s.id, s.tz, s.lang, s.remind_at, s.streak_alerts, s.sent_daily, s.sent_streak1, s.sent_streak2, u.streak, u.streak_day
     FROM push_subs s JOIN users u ON u.id = s.user_id
     WHERE u.banned = 0 AND (s.remind_at IS NOT NULL OR s.streak_alerts = 1)`,
  ).all<DueRow>();
  const groups = new Map<string, PushJob>();
  const marks: D1PreparedStatement[] = [];
  for (const r of results) {
    const kind = duePush(
      {
        tz: r.tz,
        remindAt: r.remind_at,
        streakAlerts: !!r.streak_alerts,
        sentDaily: r.sent_daily,
        sentStreak1: r.sent_streak1,
        sentStreak2: r.sent_streak2,
        streak: r.streak,
        streakDay: r.streak_day,
      },
      now,
    );
    if (!kind) continue;
    const { day } = localClock(r.tz, now);
    marks.push(env.DB.prepare(`UPDATE push_subs SET ${SENT_COLUMN[kind]} = ? WHERE id = ?`).bind(day, r.id));
    const key = `${kind}|${r.lang}|${r.streak}`;
    const job = groups.get(key) ?? { ids: [], payload: pushText(r.lang, kind, { n: r.streak }), ttl: 3 * 3600, urgency: 'normal' as const };
    job.ids.push(r.id);
    groups.set(key, job);
  }
  for (let i = 0; i < marks.length; i += 50) await env.DB.batch(marks.slice(i, i + 50));
  return [...groups.values()];
}
