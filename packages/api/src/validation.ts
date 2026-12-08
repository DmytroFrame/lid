import { zValidator } from '@hono/zod-validator';
import type { ValidationTargets } from 'hono';
import { z } from 'zod';
import { AVATAR_COLORS, MAX_BATCH, NAME_MAX, TR_LANGS, UI_LANGS } from '@lid/shared/constants';
import { isPushEndpoint, isTimeZone } from '@lid/shared/push';
import { isQid } from './lib/catalog';

/** Validates a request part; failures answer a uniform 400 without echoing the schema. */
export const validate = <T extends z.ZodType, K extends keyof ValidationTargets>(target: K, schema: T) =>
  zValidator(target, schema, (result, c) => {
    if (!result.success) return c.json({ error: 'bad request' }, 400);
  });

const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });

export const qid = z.string().max(8).refine(isQid);
export const lang = z.enum(TR_LANGS);
export const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const clientId = z.string().min(1).max(40);

/** Control and format characters (bidi overrides, zero-width) would let names spoof others on the leaderboard. */
export const name = z
  .string()
  .max(200)
  .transform((n) => n.replace(/\p{C}/gu, '').replace(/\s+/g, ' ').trim())
  .refine((n) => n.length >= 2 && [...n].length <= NAME_MAX);

/** Any single emoji a keyboard can type, including flags and skin-tone/ZWJ sequences. */
export const emoji = z
  .string()
  .max(32)
  .refine((e) => [...segmenter.segment(e)].length === 1 && /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(e));

export const color = z
  .number()
  .int()
  .min(0)
  .max(AVATAR_COLORS.length - 1);

export const registerBody = z.object({
  id: z.uuidv4(),
  secret: z.string().regex(/^[A-Za-z0-9_-]{40,64}$/),
  name,
  emoji,
  color,
});

export const updateMeBody = z.object({ name: name.optional(), emoji: emoji.optional(), color: color.optional() });

export const dayQuery = z.object({ day: day.optional() });

/**
 * Item shape is strict, but the day window is checked in the handler: an answer that sat in an offline
 * queue too long must be dropped, not make the whole batch fail forever.
 */
export const answersBody = z.object({
  answers: z
    .array(
      z.object({
        id: clientId,
        qid,
        choice: z.number().int().min(0).max(3),
        day,
        ts: z.number().finite(),
        /** Translation used while answering (analytics only). */
        tr: z.boolean().optional(),
      }),
    )
    .max(MAX_BATCH),
});

export const examBody = z.object({
  id: clientId,
  ts: z.number().finite(),
  durationS: z.number().finite(),
  answers: z
    .array(z.object({ qid, choice: z.number().int().min(0).max(3) }))
    .min(1)
    .max(33),
});

export const cardsBody = z.object({
  cards: z
    .array(
      z.object({
        qid,
        box: z.number().int().min(0).max(6),
        due: z.number().finite(),
        updated: z.number().finite(),
      }),
    )
    .max(MAX_BATCH),
});

export const leaderboardQuery = z.object({
  period: z.enum(['week', 'all']).default('all'),
  day: day.optional(),
  me: z.uuidv4().optional(),
});

export const translateQuery = z.object({ to: lang, qid, w: z.string().trim().min(1).max(60) });
export const questionParams = z.object({ lang, qid });

export const vocabBody = z.object({
  words: z
    .array(
      z.object({
        id: z.string().min(3).max(100),
        word: z.string().trim().min(1).max(80),
        translation: z.string().trim().max(200),
        gender: z.enum(['m', 'f', 'n', 'pl']).nullish(),
        lang,
        qid: qid.nullish(),
        addedAt: z.number().finite(),
        box: z.number().int().min(0).max(6),
        due: z.number().finite(),
        updated: z.number().finite(),
        deleted: z.boolean(),
      }),
    )
    .max(MAX_BATCH),
});

const b64url = (min: number, max: number) => z.string().min(min).max(max).regex(/^[A-Za-z0-9_-]+=*$/);
export const pushEndpoint = z.string().max(1000).refine(isPushEndpoint);

/** Notification settings of one device (same for browsers and the native app). */
const pushSettings = {
  tz: z.string().max(64).refine(isTimeZone),
  lang: z.enum(UI_LANGS),
  remindAt: z.number().int().min(0).max(24 * 60 - 1).nullable(),
  streakAlerts: z.boolean(),
  liveAlerts: z.boolean(),
};

/** A browser PushSubscription plus this device's notification settings. */
export const pushBody = z.object({
  endpoint: pushEndpoint,
  keys: z.object({ p256dh: b64url(80, 100), auth: b64url(16, 32) }),
  ...pushSettings,
});

/** FCM registration token of the native app (Android directly, iOS through APNs). */
export const fcmToken = z.string().min(100).max(4096).regex(/^[A-Za-z0-9:_-]+$/);

/** The native app's FCM token plus this device's notification settings. */
export const nativePushBody = z.object({ token: fcmToken, platform: z.enum(['android', 'ios']), ...pushSettings });

/** One of the caller's devices: a browser endpoint or a native token. */
export const pushDevice = z.union([z.object({ endpoint: pushEndpoint }), z.object({ token: fcmToken })]);
