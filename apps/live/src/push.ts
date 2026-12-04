import { duePush, localClock, pushText, type PushPayload } from '@lid/shared/push';
import { buildPushRequest } from './webpush';

export type PushEnv = { DB: D1Database; VAPID_PRIVATE_JWK?: string; APP_URL?: string };

/** A batch of devices that get the same message. Big jobs are delivered in slices (see LiveRoom.alarm). */
export type PushJob = { ids: string[]; payload: PushPayload; ttl: number; urgency: 'normal' | 'high'; logId?: string };

/**
 * Devices handled per invocation. The Workers Free plan allows 50 outgoing requests per invocation, so a
 * slice stays below that and the next slice runs in a fresh alarm invocation.
 */
export const PUSH_SLICE = 40;

type SubRow = { id: string; endpoint: string; p256dh: string; auth: string };

/** Sends one slice. Subscriptions the push service reports as gone (404/410) are deleted. */
export async function deliver(env: PushEnv, ids: string[], job: PushJob): Promise<{ sent: number; failed: number }> {
  if (!env.VAPID_PRIVATE_JWK || !ids.length) return { sent: 0, failed: ids.length };
  const { results } = await env.DB.prepare(`SELECT id, endpoint, p256dh, auth FROM push_subs WHERE id IN (${ids.map(() => '?').join(',')})`)
    .bind(...ids)
    .all<SubRow>();
  const gone: string[] = [];
  const outcomes = await Promise.allSettled(
    results.map(async (s) => {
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
    }),
  );
  for (const o of outcomes) if (o.status === 'rejected') console.warn('push failed:', String(o.reason));
  if (gone.length) await env.DB.prepare(`DELETE FROM push_subs WHERE id IN (${gone.map(() => '?').join(',')})`).bind(...gone).run();
  const sent = outcomes.filter((o) => o.status === 'fulfilled').length;
  return { sent, failed: ids.length - sent };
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
