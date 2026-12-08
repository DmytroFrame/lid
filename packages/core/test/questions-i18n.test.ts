import { describe, expect, it } from 'vitest';
import { STRINGS, fmt } from '../src/i18n';
import { boot, QUESTIONS } from './harness';

describe('questions', () => {
  it('pool: 300 general + 10 for the chosen state', async () => {
    const { questions } = await boot();
    expect(QUESTIONS.filter((q) => !q.st)).toHaveLength(300);
    expect(questions.poolFor(QUESTIONS, 'BY')).toHaveLength(310);
    expect(questions.poolFor(QUESTIONS, null)).toHaveLength(300);
  });

  it('2014 numbering and answer order', async () => {
    const { questions } = await boot();
    const q1 = QUESTIONS.find((q) => q.id === '1')!;
    expect(questions.questionNumber(q1, '2025')).toBe('1');
    expect(questions.questionNumber(q1, '2014')).toBe(String(q1.o));
    const reordered = QUESTIONS.find((q) => q.oo)!;
    expect(questions.answerOrder(reordered, '2014')).toEqual(reordered.oo);
    expect(questions.answerOrder(reordered, '2025')).toEqual([0, 1, 2, 3]);
    const state = QUESTIONS.find((q) => q.st === 'BY')!;
    expect(questions.questionNumber(state, '2014')).toBe(state.id.split('-')[1]);
  });

  it('topics follow the chosen edition; state questions form their own topic', async () => {
    const { questions } = await boot();
    const byOld = (n: number) => QUESTIONS.find((q) => q.o === n)!;
    expect(questions.inQuestionTopic(byOld(149), 'recht', '2014')).toBe(true);
    expect(questions.inQuestionTopic(byOld(69), 'kommune', '2014')).toBe(true);
    expect(questions.inQuestionTopic(byOld(69), 'foederalismus', '2014')).toBe(true);
    const state = QUESTIONS.find((q) => q.st === 'BY')!;
    expect(questions.inQuestionTopic(state, 'land', '2025')).toBe(true);
    expect(questions.inQuestionTopic(state, 'recht', '2025')).toBe(false);
  });

  it('loads questions and prebuilt translations through the platform', async () => {
    const { questions } = await boot();
    expect(await questions.loadQuestions()).toHaveLength(QUESTIONS.length);
    const tr = await questions.loadTranslation('uk', '1');
    expect(tr.q.length).toBeGreaterThan(5);
    expect(tr.a).toHaveLength(4);
  });

  it('retries loading questions after a failure', async () => {
    let fail = true;
    const { questions } = await boot({ loadQuestions: async () => (fail ? Promise.reject(new Error('offline')) : QUESTIONS) });
    await expect(questions.loadQuestions()).rejects.toThrow('offline');
    fail = false;
    expect(await questions.loadQuestions()).toHaveLength(QUESTIONS.length);
  });
});

describe('i18n', () => {
  it('every language has every key of English, all non-empty', () => {
    const keys = Object.keys(STRINGS.en).sort();
    for (const [lang, dict] of Object.entries(STRINGS)) {
      expect(Object.keys(dict).sort(), lang).toEqual(keys);
      for (const k of keys) expect((dict as Record<string, string>)[k], `${lang}.${k}`).toBeTruthy();
    }
  });

  it('fmt fills placeholders', () => {
    expect(fmt('{n} of {total}', { n: 3, total: 10 })).toBe('3 of 10');
    expect(fmt('{missing}!', {})).toBe('!');
  });
});

describe('util', () => {
  it('uuid v4 shape and uniqueness', async () => {
    const { uuid } = await import('../src/util');
    const ids = new Set(Array.from({ length: 1000 }, uuid));
    expect(ids.size).toBe(1000);
    for (const id of [...ids].slice(0, 20)) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
