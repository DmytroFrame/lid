import type { Lang } from '@lid/shared/constants';
import { platform } from './platform';
import type { CardState, ExamResult, PendingAnswer, Profile, QProgress } from './store';
import type { Gender, VocabWord } from './vocab';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}, profile?: Profile): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set('Content-Type', 'application/json');
  if (profile) headers.set('Authorization', `Bearer ${profile.id}.${profile.secret}`);
  // Without a timeout a stalled connection would leave the sync loop waiting forever.
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 15_000);
  try {
    const res = await fetch(`${platform().apiBase}/api${path}`, { ...init, headers, signal: abort.signal });
    if (!res.ok) throw new ApiError(res.status, await res.text());
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export type UserStats = {
  id: string;
  name: string;
  emoji: string;
  color: number;
  total: number;
  wrong: number;
  streak: number;
  bestStreak: number;
  todayCount: number;
  role: 'student' | 'teacher';
};

export type LeaderRow = {
  id: string;
  name: string;
  emoji: string;
  color: number;
  total: number;
  wrong: number;
  per100: number;
  streak: number;
};

export const api = {
  register: (p: Profile) =>
    request('/users', {
      method: 'POST',
      body: JSON.stringify({ id: p.id, secret: p.secret, name: p.name, emoji: p.emoji, color: p.color }),
    }),
  me: (p: Profile, day: string) => request<UserStats>(`/me?day=${day}`, {}, p),
  updateMe: (p: Profile, patch: Partial<Pick<Profile, 'name' | 'emoji' | 'color'>>) =>
    request('/me', { method: 'PATCH', body: JSON.stringify(patch) }, p),
  answers: (p: Profile, answers: PendingAnswer[]) =>
    request<{ accepted: number; user: UserStats }>('/answers', { method: 'POST', body: JSON.stringify({ answers }) }, p),
  leaderboard: (period: 'week' | 'all', day: string, me?: string) =>
    request<{ min: number; top: LeaderRow[]; me: (LeaderRow & { rank: number | null }) | null }>(
      `/leaderboard?period=${period}&day=${day}${me ? `&me=${me}` : ''}`,
    ),
  progress: (p: Profile) =>
    request<{
      progress: Record<string, QProgress>;
      cards: Record<string, CardState>;
      exams: ExamResult[];
      vocab: VocabWord[];
      usage: { answers: number; translated: number };
    }>('/progress', {}, p),
  saveVocab: (p: Profile, words: VocabWord[]) => request('/vocab', { method: 'POST', body: JSON.stringify({ words }) }, p),
  saveExam: (p: Profile, exam: { id: string; ts: number; durationS: number; answers: { qid: string; choice: number }[] }) =>
    request<{ ok: true; score: number }>('/exams', { method: 'POST', body: JSON.stringify(exam) }, p),
  saveCards: (p: Profile, cards: (CardState & { qid: string })[]) =>
    request('/cards', { method: 'POST', body: JSON.stringify({ cards }) }, p),
  hint: (lang: Lang, qid: string) => request<{ hint: string }>(`/hint/${lang}/${encodeURIComponent(qid)}`),
  translateWord: (to: Lang, qid: string, w: string) =>
    // v=3: responses include the (validated) noun gender; the new URL bypasses service-worker copies of older answers.
    request<{ t: string; lemma?: string; g?: Gender }>(`/translate?to=${to}&qid=${encodeURIComponent(qid)}&w=${encodeURIComponent(w)}&v=3`),
  deleteMe: (p: Profile) => request('/me', { method: 'DELETE' }, p),
};
