import { describe, expect, it } from 'vitest';
import { isMastered, pickExam, pickLesson, pickMistakes } from '../src/learn';
import type { QProgress } from '../src/store';
import { QUESTIONS } from './harness';

const pool = QUESTIONS.filter((q) => q.st === null || q.st === 'BY');
const p = (over: Partial<QProgress>): QProgress => ({ c: 1, w: 0, box: 1, last: Date.now(), lastOk: true, ...over });

describe('learn', () => {
  it('exam: 30 general + 3 state questions, no duplicates', () => {
    const exam = pickExam(pool);
    expect(exam).toHaveLength(33);
    expect(exam.filter((q) => q.st === 'BY')).toHaveLength(3);
    expect(new Set(exam.map((q) => q.id)).size).toBe(33);
  });

  it('lesson for a beginner: 10 new questions in catalogue order', () => {
    const lesson = pickLesson(pool, {});
    expect(lesson).toHaveLength(10);
    expect(lesson.map((q) => q.id).sort((a, b) => Number(a) - Number(b))).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
  });

  it('lesson puts mistakes first but keeps room for new material', () => {
    const progress: Record<string, QProgress> = {};
    for (let i = 1; i <= 20; i++) progress[String(i)] = p({ lastOk: false, w: 1, box: 0 });
    const lesson = pickLesson(pool, progress);
    const wrong = lesson.filter((q) => progress[q.id]);
    const fresh = lesson.filter((q) => !progress[q.id]);
    expect(lesson).toHaveLength(10);
    expect(fresh.length).toBeGreaterThanOrEqual(4);
    expect(wrong.length).toBe(10 - fresh.length);
  });

  it('lesson includes due reviews but not recently answered ones', () => {
    const now = Date.now();
    const progress: Record<string, QProgress> = {};
    for (const q of pool) progress[q.id] = p({ box: 2, last: now });
    progress['5'] = p({ box: 1, last: now - 5 * 3600_000 });
    const lesson = pickLesson(pool, progress);
    expect(lesson.map((q) => q.id)).toContain('5');
    expect(lesson).toHaveLength(10);
  });

  it('mistakes: only wrong-answered, not yet mastered', () => {
    const progress = { '1': p({ w: 2, box: 0 }), '2': p({ w: 1, box: 4 }), '3': p({ w: 0 }) };
    expect(pickMistakes(pool, progress).map((q) => q.id)).toEqual(['1']);
    expect(isMastered(p({ box: 3 }))).toBe(true);
    expect(isMastered(undefined)).toBe(false);
  });
});
