import { Hono } from 'hono';
import { z } from 'zod';
import { LANG_ENGLISH_NAMES } from '@lid/shared/constants';
import type { AppEnv } from '../env';
import { aiErrorResponse, askJson, BadInput, cachedAi } from '../lib/ai';
import { getQuestion } from '../lib/catalog';
import { questionParams, translateQuery, validate } from '../validation';

const WORD_RE = /[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu;

const wordResult = z.object({
  t: z.string().trim().min(1).max(120),
  lemma: z.string().trim().max(80).optional().catch(undefined),
  /** Grammatical gender of nouns: m (der), f (die), n (das), pl (plural-only / plural form). */
  g: z.enum(['m', 'f', 'n', 'pl']).optional().catch(undefined),
});
const questionResult = z.object({
  q: z.string().min(1),
  a: z.array(z.string()).length(4),
  x: z.string().optional().catch(undefined),
});
const hintResult = z.object({ hint: z.string().trim().min(1).max(600) });

const LONG_CACHE = 'public, max-age=2592000, immutable';

export const aiRoutes = new Hono<AppEnv>()
  /**
   * Translates one word of a catalogue question. The word must occur in that question or its answers and the
   * context sentence is built here, so the set of possible AI requests (and cache keys) is finite.
   */
  .get('/translate', validate('query', translateQuery), async (c) => {
    const { to, qid, w } = c.req.valid('query');
    try {
      // "w3": results include a validated noun gender; older cache entries are not reused.
      const result = await cachedAi(c, `w3|${to}|${qid}|${w}`, async () => {
        const { de } = getQuestion(qid);
        const text = [de.q, ...de.a].find((t) => [...t.matchAll(WORD_RE)].some((m) => m[0] === w));
        if (!text) throw new BadInput();
        const ctx = text === de.q ? de.q : `${de.q} — ${text}`;
        const raw = await askJson(
          c,
          `You are a German→${LANG_ENGLISH_NAMES[to]} dictionary for learners preparing for the German citizenship test. ` +
            `Reply with JSON only: {"t": "<translation into ${LANG_ENGLISH_NAMES[to]}, max 6 words>", ` +
            `"lemma": "<German dictionary form: nouns in singular with article (e.g. 'die Wahl'), verbs as infinitive without article (e.g. 'passieren'), adjectives in base form>", ` +
            `"g": "<only for nouns: m, f or n by the singular article; pl only for plural-only nouns; omit for verbs, adjectives and other words>"}`,
          `Word: "${w}"\nSentence: "${ctx}"`,
          120,
        );
        const parsed = wordResult.parse(raw);
        // German capitalises every noun: a lowercase word is never one, whatever the model says.
        if (!/^\p{Lu}/u.test(w)) {
          const lemma = parsed.lemma?.replace(/^(der|die|das)\s+/i, '');
          return { t: parsed.t, ...(lemma ? { lemma: lemma.toLowerCase() === lemma ? lemma : w } : {}) };
        }
        return parsed;
      });
      c.header('Cache-Control', LONG_CACHE);
      return c.json(result);
    } catch (e) {
      return aiErrorResponse(c, e);
    }
  })

  /** Full translation of one question for languages without a prebuilt file (th, ro, es). */
  .get('/qtr/:lang/:qid', validate('param', questionParams), async (c) => {
    const { lang, qid } = c.req.valid('param');
    try {
      const result = await cachedAi(c, `q|${lang}|${qid}`, async () => {
        const { de, en } = getQuestion(qid);
        const raw = await askJson(
          c,
          `Translate a German citizenship test question into ${LANG_ENGLISH_NAMES[lang]}. ` +
            'Keep proper names, institutions and laws recognisable. Keep answer order. ' +
            'Reply with JSON only: {"q": "...", "a": ["...", "...", "...", "..."], "x": "..."} where x is the translated explanation.',
          JSON.stringify({ german: { q: de.q, a: de.a }, english_reference: { q: en?.q, a: en?.a, explanation: en?.x } }),
          1500,
        );
        return questionResult.parse(raw);
      });
      c.header('Cache-Control', LONG_CACHE);
      return c.json(result);
    } catch (e) {
      return aiErrorResponse(c, e);
    }
  })

  /** A short memory aid ("Eselsbrücke") for the correct answer, in the learner's language. */
  .get('/hint/:lang/:qid', validate('param', questionParams), async (c) => {
    const { lang, qid } = c.req.valid('param');
    try {
      const result = await cachedAi(c, `h|${lang}|${qid}`, async () => {
        const { de } = getQuestion(qid);
        const raw = await askJson(
          c,
          `You help people memorise answers for the German citizenship test ("Leben in Deutschland"). ` +
            `Write a short, vivid memory aid in ${LANG_ENGLISH_NAMES[lang]} (max 2 sentences) that links the question to the correct answer: ` +
            'a mnemonic, a rhyme, a vivid image or a logical rule of thumb. Keep the key German words in German in quotes. ' +
            'Do not invent facts. Reply with JSON only: {"hint": "..."}',
          JSON.stringify({ question: de.q, correct_answer: de.a[de.s], wrong_answers: de.a.filter((_, i) => i !== de.s) }),
          250,
        );
        return hintResult.parse(raw);
      });
      c.header('Cache-Control', LONG_CACHE);
      return c.json(result);
    } catch (e) {
      return aiErrorResponse(c, e);
    }
  });
