import { DAILY_GOAL, MAX_BATCH } from '@lid/shared/constants';
import { addDays, localDay } from '@lid/shared/dates';
import { api, ApiError, type UserStats } from './api';
import { platform } from './platform';
import { takeTranslation } from './trUsage';
import { uuid } from './util';
import {
  activeProfile,
  getState,
  setState,
  type ExamResult,
  type PendingAnswer,
  type Profile,
  type QProgress,
  type State,
} from './store';

function saveStats(profileId: string, u: UserStats, day: string) {
  setState((s) => ({
    ...s,
    stats: {
      ...s.stats,
      [profileId]: { total: u.total, wrong: u.wrong, streak: u.streak, bestStreak: u.bestStreak, todayCount: u.todayCount, day, role: u.role },
    },
  }));
}

const nextBox = (p: QProgress | undefined, ok: boolean) => (ok ? Math.min((p?.box ?? 0) + 1, 5) : 0);

/** Records an answer locally right away and queues it for the server. */
export function recordAnswer(qid: string, choice: number, correct: boolean) {
  const s = getState();
  const profile = activeProfile(s);
  if (!profile) return;
  const answer: PendingAnswer = { id: uuid(), qid, choice, ok: correct, day: localDay(), ts: Date.now(), tr: takeTranslation(qid) };
  setState((s) => {
    const prog = s.progress[profile.id] ?? {};
    const p = prog[qid];
    return {
      ...s,
      progress: {
        ...s.progress,
        [profile.id]: {
          ...prog,
          [qid]: {
            c: (p?.c ?? 0) + (correct ? 1 : 0),
            w: (p?.w ?? 0) + (correct ? 0 : 1),
            box: nextBox(p, correct),
            last: answer.ts,
            lastOk: correct,
          },
        },
      },
      queue: { ...s.queue, [profile.id]: [...(s.queue[profile.id] ?? []), answer] },
    };
  });
  scheduleFlush();
}

let flushTimer: ReturnType<typeof setTimeout> | undefined;
let flushing = false;

export function scheduleFlush(delay = 1500) {
  clearTimeout(flushTimer);
  flushTimer = setTimeout(flush, delay);
}

/** Uploads queued answers, exams and flashcards for every profile on this device. */
export async function flush() {
  if (flushing || !platform().isOnline()) return;
  flushing = true;
  let retry = false;
  try {
    for (const profile of getState().profiles) {
      try {
        await flushExams(profile);
        await flushCards(profile);
        await flushVocab(profile);
        const batch = (getState().queue[profile.id] ?? []).slice(0, MAX_BATCH);
        if (!batch.length) continue;
        const res = await api.answers(profile, batch).catch((e) => {
          // The server rejected the batch as malformed (e.g. a question removed from the catalogue):
          // retrying can never succeed, so drop it instead of blocking the queue forever.
          if (e instanceof ApiError && e.status === 400) return null;
          throw e;
        });
        const sent = new Set(batch.map((a) => a.id));
        setState((s) => ({
          ...s,
          queue: { ...s.queue, [profile.id]: (s.queue[profile.id] ?? []).filter((a) => !sent.has(a.id)) },
        }));
        if (res) saveStats(profile.id, res.user, localDay());
        if (getState().queue[profile.id]?.length) retry = true;
      } catch (e) {
        // A deleted account would otherwise retry forever.
        if (e instanceof ApiError && e.status === 401) continue;
        scheduleFlush(15000);
      }
    }
  } finally {
    flushing = false;
  }
  if (retry) scheduleFlush(100);
  else await refreshStats();
}

async function flushExams(profile: Profile) {
  for (const exam of getState().examQueue[profile.id] ?? []) {
    await api.saveExam(profile, exam).catch((e) => {
      if (!(e instanceof ApiError && e.status === 400)) throw e;
    });
    setState((s) => ({
      ...s,
      examQueue: { ...s.examQueue, [profile.id]: (s.examQueue[profile.id] ?? []).filter((e) => e.id !== exam.id) },
    }));
  }
}

async function flushCards(profile: Profile) {
  const dirty = (getState().cardsDirty[profile.id] ?? []).slice(0, MAX_BATCH);
  if (!dirty.length) return;
  const cards = getState().cards[profile.id] ?? {};
  await api
    .saveCards(
      profile,
      dirty.filter((qid) => cards[qid]).map((qid) => ({ qid, ...cards[qid] })),
    )
    .catch((e) => {
      if (!(e instanceof ApiError && e.status === 400)) throw e;
    });
  const sent = new Set(dirty);
  setState((s) => ({
    ...s,
    cardsDirty: { ...s.cardsDirty, [profile.id]: (s.cardsDirty[profile.id] ?? []).filter((q) => !sent.has(q)) },
  }));
}

async function flushVocab(profile: Profile) {
  const dirty = (getState().vocabDirty[profile.id] ?? []).slice(0, MAX_BATCH);
  if (!dirty.length) return;
  const words = getState().vocab[profile.id] ?? {};
  await api
    .saveVocab(
      profile,
      dirty.filter((id) => words[id]).map((id) => words[id]),
    )
    .catch((e) => {
      // 400: malformed, 409: dictionary full — retrying won't help.
      if (!(e instanceof ApiError && (e.status === 400 || e.status === 409))) throw e;
    });
  const sent = new Set(dirty);
  setState((s) => ({
    ...s,
    vocabDirty: { ...s.vocabDirty, [profile.id]: (s.vocabDirty[profile.id] ?? []).filter((id) => !sent.has(id)) },
  }));
}

export async function refreshStats() {
  const profile = activeProfile(getState());
  if (!profile || !platform().isOnline()) return;
  try {
    const day = localDay();
    saveStats(profile.id, await api.me(profile, day), day);
  } catch {
    /* offline or server down: keep cached stats */
  }
}

/**
 * Merges the server copy of the learning state into this device (newest wins per question),
 * so progress, flashcards and exam history follow the account to a new phone.
 */
const PULL_EVERY_MS = 6 * 60 * 60 * 1000;

export async function pullProgress({ force = false } = {}) {
  const profile = activeProfile(getState());
  if (!profile || !platform().isOnline()) return;
  // /progress reads the user's whole answer history; this device already has its own answers, so
  // other devices' changes only need merging now and then (restore and profile switch force it).
  const key = `lid-last-pull-${profile.id}`;
  const storage = platform().storage;
  const last = Number(storage.get(key) ?? 0);
  if (!force && Date.now() - last < PULL_EVERY_MS) return;
  try {
    const remote = await api.progress(profile);
    storage.set(key, String(Date.now()));
    setState((s) => {
      const localP = s.progress[profile.id] ?? {};
      const progress = { ...localP };
      for (const [qid, p] of Object.entries(remote.progress)) {
        if (!progress[qid] || p.last > progress[qid].last) progress[qid] = p;
      }
      const localC = s.cards[profile.id] ?? {};
      const cards = { ...localC };
      for (const [qid, c] of Object.entries(remote.cards)) {
        if (!cards[qid] || c.updated > cards[qid].updated) cards[qid] = c;
      }
      const vocab = { ...(s.vocab[profile.id] ?? {}) };
      for (const w of remote.vocab) {
        if (!vocab[w.id] || w.updated > vocab[w.id].updated) vocab[w.id] = w;
      }
      const known = new Set((s.exams[profile.id] ?? []).map((e) => e.id));
      const exams = [...(s.exams[profile.id] ?? []), ...remote.exams.filter((e) => !known.has(e.id))]
        .sort((a, b) => b.ts - a.ts)
        .slice(0, 50);
      return {
        ...s,
        progress: { ...s.progress, [profile.id]: progress },
        cards: { ...s.cards, [profile.id]: cards },
        exams: { ...s.exams, [profile.id]: exams },
        vocab: { ...s.vocab, [profile.id]: vocab },
        usage: { ...s.usage, [profile.id]: remote.usage },
      };
    });
  } catch {
    /* offline: keep local state */
  }
}

/** Stores a finished mock exam locally and queues it for the server (which recomputes the score). */
export function recordExam(answers: { qid: string; choice: number; correct: boolean }[], durationS: number) {
  const profile = activeProfile(getState());
  if (!profile || !answers.length) return;
  const id = uuid();
  const ts = Date.now();
  const result: ExamResult = {
    id,
    ts,
    score: answers.filter((a) => a.correct).length,
    total: 33,
    durationS,
    wrong: answers.filter((a) => !a.correct).map((a) => a.qid),
  };
  setState((s) => ({
    ...s,
    exams: { ...s.exams, [profile.id]: [result, ...(s.exams[profile.id] ?? [])].slice(0, 50) },
    examQueue: {
      ...s.examQueue,
      [profile.id]: [...(s.examQueue[profile.id] ?? []), { id, ts, durationS, answers: answers.map(({ qid, choice }) => ({ qid, choice })) }],
    },
  }));
  scheduleFlush(300);
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** Flashcard intervals by box: again soon, then 1, 3, 7, 16, 35 days. */
const CARD_INTERVALS = [10 * MINUTE, DAY, 3 * DAY, 7 * DAY, 16 * DAY, 35 * DAY];

export function reviewCard(qid: string, knew: boolean) {
  const profile = activeProfile(getState());
  if (!profile) return;
  setState((s) => {
    const cards = s.cards[profile.id] ?? {};
    const box = knew ? Math.min((cards[qid]?.box ?? 0) + 1, CARD_INTERVALS.length - 1) : 0;
    const now = Date.now();
    const dirty = s.cardsDirty[profile.id] ?? [];
    return {
      ...s,
      cards: { ...s.cards, [profile.id]: { ...cards, [qid]: { box, due: now + CARD_INTERVALS[box], updated: now } } },
      cardsDirty: { ...s.cardsDirty, [profile.id]: dirty.includes(qid) ? dirty : [...dirty, qid] },
    };
  });
  scheduleFlush(3000);
}

/** Uploads soon after the network returns or the app comes back to the foreground. */
export function startSync() {
  const p = platform();
  p.onOnline(() => scheduleFlush(200));
  p.onForegroundChange((fg) => fg && scheduleFlush(200));
}

/** Server stats merged with answers that are still waiting in the offline queue. */
export function displayStats(s: State) {
  const id = s.activeId ?? '';
  const today = localDay();
  const server = s.stats[id];
  const pending = s.queue[id] ?? [];
  const serverToday = server?.day === today ? server.todayCount : 0;
  const todayCount = serverToday + pending.filter((a) => a.day === today).length;

  // Cached stats may come from an earlier day; the streak survives only if yesterday's goal was met.
  let streak = 0;
  if (server?.day === today) streak = server.streak;
  else if (server?.day === addDays(today, -1) && server.todayCount >= DAILY_GOAL) streak = server.streak;
  if (serverToday < DAILY_GOAL && todayCount >= DAILY_GOAL) streak += 1;

  return {
    total: (server?.total ?? 0) + pending.length,
    wrong: (server?.wrong ?? 0) + pending.filter((a) => !a.ok).length,
    streak,
    bestStreak: Math.max(server?.bestStreak ?? 0, streak),
    role: server?.role ?? 'student',
    todayCount,
    pending: pending.length,
  };
}

/** Share of correct answers as "91.7%", or "–" before the first answer. */
export function accuracy(total: number, wrong: number): string {
  return total ? `${(((total - wrong) / total) * 100).toFixed(1)}%` : '–';
}
