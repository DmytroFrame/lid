import type { QProgress } from '@/lib/store';
import type { Question } from '@/lib/questions';

const HOUR = 3600_000;
/** How long to wait before showing a question again, by Leitner box. */
const INTERVALS = [0, 4 * HOUR, 24 * HOUR, 3 * 24 * HOUR, 7 * 24 * HOUR, 21 * 24 * HOUR];

export const isMastered = (p?: QProgress) => (p?.box ?? 0) >= 3;

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** A learning session: recent mistakes first, then due reviews, then new questions in catalog order. */
export function pickLesson(pool: Question[], progress: Record<string, QProgress>, size = 10): Question[] {
  const now = Date.now();
  const wrong: Question[] = [];
  const due: Question[] = [];
  const fresh: Question[] = [];
  const later: Question[] = [];
  for (const q of pool) {
    const p = progress[q.id];
    if (!p) fresh.push(q);
    else if (!p.lastOk) wrong.push(q);
    else if (now - p.last >= INTERVALS[p.box]) due.push(q);
    else later.push(q);
  }
  // Keep roughly a third of a lesson for new material so learners keep moving forward.
  const newCount = Math.min(fresh.length, Math.max(Math.ceil(size / 3), size - wrong.length - due.length));
  const picked = [
    ...shuffle(wrong).slice(0, size - newCount),
    ...shuffle(due).sort((a, b) => (progress[a.id]?.box ?? 0) - (progress[b.id]?.box ?? 0)),
  ].slice(0, size - newCount);
  picked.push(...fresh.slice(0, size - picked.length));
  if (picked.length < size) {
    const oldest = later.sort((a, b) => progress[a.id].last - progress[b.id].last);
    picked.push(...oldest.slice(0, size - picked.length));
  }
  return shuffle(picked);
}

/** Like the real test: 30 of the 300 general questions + 3 of the 10 state questions. */
export function pickExam(pool: Question[]): Question[] {
  const general = shuffle(pool.filter((q) => !q.st)).slice(0, 30);
  const state = shuffle(pool.filter((q) => q.st)).slice(0, 3);
  return [...general, ...state];
}

export function pickMistakes(pool: Question[], progress: Record<string, QProgress>, size = 10): Question[] {
  return shuffle(pool.filter((q) => progress[q.id]?.w && !isMastered(progress[q.id]))).slice(0, size);
}
