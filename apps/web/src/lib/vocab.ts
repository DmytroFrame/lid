import type { Lang } from '@lid/shared/constants';
import { activeProfile, getState, setState } from '@/lib/store';
import { scheduleFlush } from '@/lib/sync';

export type Gender = 'm' | 'f' | 'n' | 'pl';

/** A word in the personal dictionary (same shape as the server's `vocab` table). */
export type VocabWord = {
  id: string;
  /** Dictionary form; nouns carry their article ("die Wahl"). */
  word: string;
  translation: string;
  gender?: Gender | null;
  lang: Lang;
  qid?: string | null;
  addedAt: number;
  box: number;
  due: number;
  updated: number;
  deleted: boolean;
};

export const GENDER_COLORS: Record<Gender, string> = {
  m: '#1c7ed6', // der — blue
  f: '#e03131', // die — red
  n: '#2f9e44', // das — green
  pl: '#868e96', // plural — grey
};

const ARTICLES: Record<string, Gender> = { der: 'm', die: 'f', das: 'n' };

/** Splits "die Wahl" into article and base word. */
export function splitArticle(word: string): { article: string | null; base: string } {
  const m = /^(der|die|das)\s+(.+)$/i.exec(word.trim());
  return m ? { article: m[1].toLowerCase(), base: m[2] } : { article: null, base: word.trim() };
}

/** Gender from the AI answer, or from the article when an older translation lacks it. */
export function genderOf(word: string, g?: Gender | null): Gender | null {
  if (g) return g;
  const { article } = splitArticle(word);
  return article ? ARTICLES[article] : null;
}

export const vocabId = (lang: Lang, word: string) => `${lang}:${splitArticle(word).base.toLowerCase()}`;

function write(profileId: string, entry: VocabWord) {
  setState((s) => {
    const dirty = s.vocabDirty[profileId] ?? [];
    return {
      ...s,
      vocab: { ...s.vocab, [profileId]: { ...(s.vocab[profileId] ?? {}), [entry.id]: entry } },
      vocabDirty: { ...s.vocabDirty, [profileId]: dirty.includes(entry.id) ? dirty : [...dirty, entry.id] },
    };
  });
  scheduleFlush(2000);
}

export function addWord(w: { word: string; translation: string; gender?: Gender | null; lang: Lang; qid?: string }) {
  const profile = activeProfile(getState());
  if (!profile) return;
  const now = Date.now();
  const id = vocabId(w.lang, w.word);
  const existing = getState().vocab[profile.id]?.[id];
  write(profile.id, {
    id,
    word: w.word,
    translation: w.translation,
    gender: genderOf(w.word, w.gender),
    lang: w.lang,
    qid: w.qid ?? null,
    addedAt: existing && !existing.deleted ? existing.addedAt : now,
    box: existing && !existing.deleted ? existing.box : 0,
    due: existing && !existing.deleted ? existing.due : 0,
    updated: now,
    deleted: false,
  });
}

/** Removal is a tombstone so other devices learn about it on their next sync. */
export function removeWord(id: string) {
  const profile = activeProfile(getState());
  const existing = profile && getState().vocab[profile.id]?.[id];
  if (!profile || !existing) return;
  write(profile.id, { ...existing, deleted: true, updated: Date.now() });
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const INTERVALS = [10 * MINUTE, DAY, 3 * DAY, 7 * DAY, 16 * DAY, 35 * DAY];

export function reviewWord(id: string, knew: boolean) {
  const profile = activeProfile(getState());
  const existing = profile && getState().vocab[profile.id]?.[id];
  if (!profile || !existing) return;
  const box = knew ? Math.min(existing.box + 1, INTERVALS.length - 1) : 0;
  const now = Date.now();
  write(profile.id, { ...existing, box, due: now + INTERVALS[box], updated: now });
}
