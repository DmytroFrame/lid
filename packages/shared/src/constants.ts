export const DAILY_GOAL = 10;
export const LEADERBOARD_MIN_ANSWERS = 33;
/** D1 allows at most 100 bound parameters per query. */
export const MAX_BATCH = 50;
export const NAME_MAX = 24;
/** Words a user can keep in the personal dictionary. */
export const VOCAB_MAX = 2000;
/** Answers stored per user per calendar day; protects storage against scripted flooding. */
export const DAILY_ANSWER_CAP = 1000;
/** Global ceiling on Workers AI generations per UTC day (cache misses only). */
export const AI_DAILY_LIMIT = 3000;
/** AI generations one client IP may trigger per day. */
export const AI_DAILY_LIMIT_PER_IP = 150;

/** Languages questions and words can be translated into (German is the source language). */
export const TR_LANGS = ['uk', 'en', 'ar', 'th', 'ro', 'es'] as const;
export type Lang = (typeof TR_LANGS)[number];
/** Interface languages: every translation language plus German. */
export const UI_LANGS = [...TR_LANGS, 'de'] as const;
export type UiLang = (typeof UI_LANGS)[number];
/** Languages whose full question translations ship as static files; the rest are AI-translated on demand. */
export const PREBUILT_LANGS: readonly Lang[] = ['en', 'uk', 'ar'];
export const RTL_LANGS: readonly UiLang[] = ['ar'];

export const LANG_NAMES: Record<UiLang, string> = {
  de: 'Deutsch',
  uk: 'Українська',
  en: 'English',
  ar: 'العربية',
  th: 'ไทย',
  ro: 'Română',
  es: 'Español',
};
export const LANG_ENGLISH_NAMES: Record<Lang, string> = {
  uk: 'Ukrainian',
  en: 'English',
  ar: 'Arabic',
  th: 'Thai',
  ro: 'Romanian',
  es: 'Spanish',
};

/** Languages in alphabetical order of their own names (Latin script first, then Cyrillic, Arabic, Thai). */
export function sortLangs<T extends UiLang>(langs: readonly T[]): T[] {
  const collator = new Intl.Collator('en');
  return [...langs].sort((a, b) => collator.compare(LANG_NAMES[a], LANG_NAMES[b]));
}

export const AVATAR_EMOJIS = [
  '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐸', '🐵', '🐶', '🐱', '🐰', '🐹',
  '🦉', '🦅', '🐧', '🐢', '🐙', '🦄', '🐝', '🦋', '🐬', '🦦', '🦔', '🦫',
  '😎', '🤓', '🥳', '😇', '🤠', '🧐', '😺', '👻', '👽', '🤖', '🎃', '💩',
  '🍕', '🥨', '🍺', '🌭', '🍓', '🥑', '🌻', '🌵', '⚽️', '🎸', '🚀', '⭐️',
];

/** iOS system-color gradients for avatar backgrounds. */
export const AVATAR_COLORS: readonly [string, string][] = [
  ['#FF9F0A', '#FF6B00'],
  ['#FF453A', '#D70015'],
  ['#FF375F', '#C2185B'],
  ['#BF5AF2', '#8E24AA'],
  ['#5E5CE6', '#3634A3'],
  ['#0A84FF', '#0056CC'],
  ['#64D2FF', '#0A84FF'],
  ['#30D158', '#248A3D'],
  ['#66D4CF', '#0C8F8A'],
  ['#FFD60A', '#FF9F0A'],
  ['#AC8E68', '#7D5F3C'],
  ['#8E8E93', '#48484A'],
];

export const STATES: Record<string, string> = {
  BW: 'Baden-Württemberg',
  BY: 'Bayern',
  BE: 'Berlin',
  BB: 'Brandenburg',
  HB: 'Bremen',
  HH: 'Hamburg',
  HE: 'Hessen',
  MV: 'Mecklenburg-Vorpommern',
  NI: 'Niedersachsen',
  NW: 'Nordrhein-Westfalen',
  RP: 'Rheinland-Pfalz',
  SL: 'Saarland',
  SN: 'Sachsen',
  ST: 'Sachsen-Anhalt',
  SH: 'Schleswig-Holstein',
  TH: 'Thüringen',
};
