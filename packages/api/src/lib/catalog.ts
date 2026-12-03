import questionList from '../../data/questions.json';
import solutions from '../../data/solutions.json';
import enTranslations from '../../data/en.json';

type Question = { id: string; q: string; a: string[]; s: number };
type Translation = { q: string; a: string[]; x?: string };

/** Correct answer index per question id ("1".."300", "BY-3", …). */
export const SOLUTIONS = new Map(Object.entries(solutions as Record<string, number>));

/** Own-key lookup only: `"constructor" in obj` style checks would accept prototype keys as question ids. */
export const isQid = (id: string) => SOLUTIONS.has(id);

// Bundled with the worker (≈450 KB), so AI routes never need an extra fetch for the source text.
const QUESTIONS = new Map((questionList as Question[]).map((q) => [q.id, q]));
const EN = new Map(Object.entries(enTranslations as Record<string, Translation>));

export function getQuestion(qid: string) {
  const de = QUESTIONS.get(qid);
  if (!de) throw new Error(`question ${qid} missing from catalogue`);
  return { de, en: EN.get(qid) };
}
