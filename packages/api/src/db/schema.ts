import { index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const users = sqliteTable(
  'users',
  {
    id: text().primaryKey(),
    tokenHash: text('token_hash').notNull(),
    name: text().notNull(),
    emoji: text().notNull(),
    color: integer().notNull().default(0),
    createdAt: integer('created_at').notNull(),
    // Leaderboard counters (first attempt per question per day only).
    total: integer().notNull().default(0),
    wrong: integer().notNull().default(0),
    // Streak: a day counts once the daily goal is reached (user's local calendar day, YYYY-MM-DD).
    streak: integer().notNull().default(0),
    bestStreak: integer('best_streak').notNull().default(0),
    streakDay: text('streak_day'),
    today: text(),
    todayCount: integer('today_count').notNull().default(0),
    /** student | teacher. Teachers can run live tests in the app. */
    role: text({ enum: ['student', 'teacher'] }).notNull().default('student'),
    /** Banned users can still learn but are hidden from the leaderboard and live tests. */
    banned: integer({ mode: 'boolean' }).notNull().default(false),
    lastActive: integer('last_active'),
  },
  (t) => [index('users_rate').on(t.total, t.wrong)],
);

export const weekly = sqliteTable(
  'weekly',
  {
    userId: text('user_id').notNull(),
    week: text().notNull(), // ISO week, e.g. 2026-W49
    total: integer().notNull().default(0),
    wrong: integer().notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.week] }), index('weekly_week').on(t.week, t.total)],
);

/** Every answer ever given. Client-generated ids make uploads idempotent when an offline queue is retried. */
export const answers = sqliteTable(
  'answers',
  {
    id: text().notNull(),
    userId: text('user_id').notNull(),
    qid: text().notNull(),
    correct: integer({ mode: 'boolean' }).notNull(),
    day: text().notNull(),
    ts: integer().notNull(),
    /** Only the first attempt at a question per day counts for the leaderboard. */
    counted: integer({ mode: 'boolean' }).notNull().default(true),
    /** The question's translation (or a word translation) was used before answering. */
    translated: integer({ mode: 'boolean' }).notNull().default(false),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.id] }),
    index('answers_user_day_qid').on(t.userId, t.day, t.qid),
    index('answers_user_qid_ts').on(t.userId, t.qid, t.ts),
  ],
);

/** Finished mock exams; the score is computed by the server. */
export const exams = sqliteTable(
  'exams',
  {
    id: text().notNull(),
    userId: text('user_id').notNull(),
    ts: integer().notNull(),
    score: integer().notNull(),
    total: integer().notNull(),
    durationS: integer('duration_s').notNull(),
    wrong: text({ mode: 'json' }).$type<string[]>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.id] }), index('exams_user_ts').on(t.userId, t.ts)],
);

/** Flashcard spaced-repetition state; `updated` resolves conflicts between devices. */
export const cards = sqliteTable(
  'cards',
  {
    userId: text('user_id').notNull(),
    qid: text().notNull(),
    box: integer().notNull(),
    due: integer().notNull(),
    updated: integer().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.qid] })],
);

/** Personal dictionary. Deletions are kept as tombstones so they propagate to the user's other devices. */
export const vocab = sqliteTable(
  'vocab',
  {
    userId: text('user_id').notNull(),
    id: text().notNull(), // "<lang>:<base word>"
    word: text().notNull(), // dictionary form, with article for nouns
    translation: text().notNull(),
    gender: text({ enum: ['m', 'f', 'n', 'pl'] }),
    lang: text().notNull(),
    qid: text(), // question the word was saved from
    addedAt: integer('added_at').notNull(),
    box: integer().notNull().default(0),
    due: integer().notNull().default(0),
    updated: integer().notNull(),
    deleted: integer({ mode: 'boolean' }).notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.userId, t.id] })],
);

/** One question of a live test run by a teacher: who voted for what. */
export const liveRounds = sqliteTable(
  'live_rounds',
  {
    id: text().primaryKey(),
    sessionId: text('session_id').notNull(),
    teacherId: text('teacher_id').notNull(),
    qid: text().notNull(),
    startedAt: integer('started_at').notNull(),
    closedAt: integer('closed_at').notNull(),
    /** userId → chosen answer index */
    votes: text({ mode: 'json' }).$type<Record<string, number>>().notNull(),
  },
  (t) => [index('live_rounds_session').on(t.sessionId), index('live_rounds_started').on(t.startedAt)],
);

/** Workers AI results (translations, memory hints), generated once and shared by everyone. */
export const aiCache = sqliteTable('ai_cache', {
  key: text().primaryKey(),
  result: text({ mode: 'json' }).notNull(),
  createdAt: integer('created_at').notNull(),
});

/** Global daily count of AI generations, for the cost ceiling. */
export const aiUsage = sqliteTable('ai_usage', {
  day: text().primaryKey(),
  n: integer().notNull(),
});

/** Fixed-window rate-limit counters, keyed by a hash of (bucket, client IP, window). */
export const rateLimits = sqliteTable('rate_limits', {
  key: text().primaryKey(),
  n: integer().notNull(),
  expiresAt: integer('expires_at').notNull(),
});

/**
 * Push subscriptions: one row per device, with that device's reminder settings. Web Push rows hold the
 * browser endpoint and its keys; native app rows (kind 'fcm') hold the FCM registration token in `endpoint`
 * and empty keys. Tokens never look like https URLs, so one unique column covers both.
 */
export const pushSubs = sqliteTable(
  'push_subs',
  {
    id: text().primaryKey(),
    userId: text('user_id').notNull(),
    kind: text({ enum: ['web', 'fcm'] }).notNull().default('web'),
    /** Native apps only: android | ios (both delivered through FCM). */
    platform: text({ enum: ['android', 'ios'] }),
    endpoint: text().notNull().unique(),
    p256dh: text().notNull(),
    auth: text().notNull(),
    /** IANA time zone of the device, so reminders arrive in the user's evening. */
    tz: text().notNull(),
    /** Interface language the notifications are written in. */
    lang: text().notNull(),
    /** Daily reminder time in minutes after local midnight; null = off. */
    remindAt: integer('remind_at'),
    streakAlerts: integer('streak_alerts', { mode: 'boolean' }).notNull().default(true),
    liveAlerts: integer('live_alerts', { mode: 'boolean' }).notNull().default(true),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
    /** Local day each scheduled notification was last sent (at most one of each per day). */
    sentDaily: text('sent_daily'),
    sentStreak1: text('sent_streak1'),
    sentStreak2: text('sent_streak2'),
  },
  (t) => [index('push_subs_user').on(t.userId)],
);

/** Broadcasts and live-test alerts with their delivery counts (scheduled reminders are not logged). */
export const pushLog = sqliteTable(
  'push_log',
  {
    id: text().primaryKey(),
    ts: integer().notNull(),
    kind: text({ enum: ['live', 'broadcast'] }).notNull(),
    title: text().notNull(),
    body: text().notNull(),
    audience: text().notNull(),
    queued: integer().notNull().default(0),
    sent: integer().notNull().default(0),
    failed: integer().notNull().default(0),
  },
  (t) => [index('push_log_ts').on(t.ts)],
);
