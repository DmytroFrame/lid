import { useEffect, useState } from 'react';
import { PREBUILT_LANGS, type Lang } from '@lid/shared/constants';
import { STATE_TOPIC_ID, inTopic } from '@lid/shared/topics';
import type { Numbering } from '@/lib/store';
import { api } from '@/lib/api';
import { cachedFetch, persistentCache } from '@/lib/cache';

export type Question = {
  id: string;
  /** Federal state code for state questions, null for the 300 general ones. */
  st: string | null;
  q: string;
  a: [string, string, string, string];
  s: number;
  img?: string;
  /** Number in the older catalogue edition (general questions only). */
  o?: number;
  /** Answer order of the older edition: for each displayed position, the index into `a`. */
  oo?: number[];
};
export type QuestionTr = { q: string; a: string[]; x?: string };

let questionsPromise: Promise<Question[]> | null = null;
let questionsCache: Question[] | null = null;

export function loadQuestions(): Promise<Question[]> {
  questionsPromise ??= fetch('/data/questions.json')
    .then((r) => {
      if (!r.ok) throw new Error(`questions: ${r.status}`);
      return r.json() as Promise<Question[]>;
    })
    .then((qs) => (questionsCache = qs))
    .catch((e) => {
      // Don't cache the failure (e.g. first start while offline); the next call retries.
      questionsPromise = null;
      throw e;
    });
  return questionsPromise;
}

const IDENTITY = [0, 1, 2, 3];

/** Display order of the answers (indices into `q.a`) for the chosen numbering. */
export function answerOrder(q: Question, numbering: Numbering): number[] {
  return numbering === '2014' && q.oo ? q.oo : IDENTITY;
}

/** The question's number as printed in the chosen catalogue edition. */
export function questionNumber(q: Question, numbering: Numbering): string {
  if (q.st) return q.id.split('-')[1];
  return numbering === '2014' && q.o ? String(q.o) : q.id;
}

/** Whether a question belongs to a topic module, as grouped in the chosen catalogue edition. */
export function inQuestionTopic(q: Question, topic: string, numbering: Numbering): boolean {
  return q.st ? topic === STATE_TOPIC_ID : inTopic(questionNumber(q, numbering), topic, numbering);
}

export function useQuestions(): Question[] | null {
  const [qs, setQs] = useState(questionsCache);
  useEffect(() => {
    if (qs) return;
    const load = () => loadQuestions().then(setQs, () => {});
    load();
    window.addEventListener('online', load);
    return () => window.removeEventListener('online', load);
  }, [qs]);
  return qs;
}

/** The 300 general questions plus the 10 for the chosen state. */
export function poolFor(all: Question[], state: string | null): Question[] {
  return all.filter((q) => q.st === null || q.st === state);
}

/** Must match TR_CHUNK in scripts/import-data.mjs. */
const TR_CHUNK = 50;
const prebuilt = new Map<string, Promise<Record<string, QuestionTr>>>();
const aiCache = new Map<string, Promise<QuestionTr>>();
const aiStore = persistentCache<QuestionTr>('qtr', 1000);
const hintStore = persistentCache<string>('hint', 1500);
const hintCache = new Map<string, Promise<string>>();

export function loadTranslation(lang: Lang, qid: string): Promise<QuestionTr> {
  if (PREBUILT_LANGS.includes(lang)) {
    return loadQuestions().then((qs) => {
      const chunk = Math.floor(qs.findIndex((q) => q.id === qid) / TR_CHUNK);
      const key = `${lang}/${chunk}`;
      if (!prebuilt.has(key)) {
        const p = fetch(`/data/tr/${key}.json`).then((r) => {
          if (!r.ok) throw new Error('fetch failed');
          return r.json() as Promise<Record<string, QuestionTr>>;
        });
        p.catch(() => prebuilt.delete(key));
        prebuilt.set(key, p);
      }
      return prebuilt.get(key)!.then((part) => part[qid]);
    });
  }
  const key = `${lang}:${qid}`;
  if (!aiCache.has(key)) {
    const p = cachedFetch(aiStore, key, () =>
      fetch(`/api/qtr/${lang}/${encodeURIComponent(qid)}`).then((r) => {
        if (!r.ok) throw new Error('translation failed');
        return r.json() as Promise<QuestionTr>;
      }),
    );
    p.catch(() => aiCache.delete(key));
    aiCache.set(key, p);
  }
  return aiCache.get(key)!;
}

export function useTranslation(lang: Lang, qid: string, enabled: boolean) {
  const [state, setState] = useState<{ data?: QuestionTr; error?: boolean; key?: string }>({});
  const key = `${lang}:${qid}`;
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    loadTranslation(lang, qid).then(
      (data) => alive && setState({ data, key }),
      () => alive && setState({ error: true, key }),
    );
    return () => {
      alive = false;
    };
  }, [lang, qid, enabled, key]);
  return state.key === key ? state : {};
}

export function loadHint(lang: Lang, qid: string): Promise<string> {
  const key = `${lang}:${qid}`;
  if (!hintCache.has(key)) {
    const p = cachedFetch(hintStore, key, () => api.hint(lang, qid).then((r) => r.hint));
    p.catch(() => hintCache.delete(key));
    hintCache.set(key, p);
  }
  return hintCache.get(key)!;
}

/** Downloads all translation chunks of a prebuilt language in the background, so they work offline. */
export async function prefetchTranslations(lang: Lang) {
  if (!PREBUILT_LANGS.includes(lang)) return;
  const qs = await loadQuestions();
  for (let chunk = 0; chunk * TR_CHUNK < qs.length; chunk++) {
    const key = `${lang}/${chunk}`;
    if (prebuilt.has(key)) continue;
    const p = fetch(`/data/tr/${key}.json`).then((r) => r.json() as Promise<Record<string, QuestionTr>>);
    p.catch(() => prebuilt.delete(key));
    prebuilt.set(key, p);
    await p.catch(() => {});
  }
}
