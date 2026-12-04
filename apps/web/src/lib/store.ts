import { useRef, useSyncExternalStore } from 'react';
import { TR_LANGS, UI_LANGS, type Lang, type UiLang } from '@lid/shared/constants';
import { DEFAULT_REMIND_AT } from '@lid/shared/push';
import type { VocabWord } from '@/lib/vocab';

export type Profile = { id: string; secret: string; name: string; emoji: string; color: number };
/** '2014': numbering and answer order of older printed catalogues (Stand 2013/2014, EinbTestV Anlage 1). */
export type Numbering = '2025' | '2014';
/** Notification preferences of this device (sent to the server with the push subscription). */
export type PushPrefs = { remindAt: number | null; streakAlerts: boolean; liveAlerts: boolean };
export type Settings = {
  uiLang: UiLang;
  trLang: Lang;
  state: string | null;
  hintSeen: boolean;
  numbering: Numbering;
  vibration: boolean;
  push: PushPrefs;
  /** The home-screen card offering notifications was closed. */
  pushPromptDismissed: boolean;
};
/** Leitner-style progress per question. `box` grows with consecutive correct answers. */
export type QProgress = { c: number; w: number; box: number; last: number; lastOk: boolean };
/** `ok` is only for local display; the server decides correctness itself. */
export type PendingAnswer = { id: string; qid: string; choice: number; ok: boolean; day: string; ts: number; tr?: boolean };
/** Flashcard spaced-repetition state; `updated` resolves conflicts between devices. */
export type CardState = { box: number; due: number; updated: number };
export type ExamResult = { id: string; ts: number; score: number; total: number; durationS: number; wrong: string[] };
export type PendingExam = { id: string; ts: number; durationS: number; answers: { qid: string; choice: number }[] };
export type ServerStats = {
  total: number;
  wrong: number;
  streak: number;
  bestStreak: number;
  todayCount: number;
  day: string;
  role?: 'student' | 'teacher';
};

export type State = {
  profiles: Profile[];
  activeId: string | null;
  settings: Settings;
  progress: Record<string, Record<string, QProgress>>;
  queue: Record<string, PendingAnswer[]>;
  stats: Record<string, ServerStats>;
  cards: Record<string, Record<string, CardState>>;
  /** Question ids whose card state still has to be uploaded. */
  cardsDirty: Record<string, string[]>;
  exams: Record<string, ExamResult[]>;
  examQueue: Record<string, PendingExam[]>;
  vocab: Record<string, Record<string, VocabWord>>;
  /** Translation usage from the server: answers given / answers given with a translation. */
  usage: Record<string, { answers: number; translated: number }>;
  /** Dictionary ids that still have to be uploaded. */
  vocabDirty: Record<string, string[]>;
};

const KEY = 'lid-state-v1';

const deviceLang = (navigator.language || 'en').slice(0, 2);
const detectUiLang = (): UiLang => (UI_LANGS.includes(deviceLang as UiLang) ? (deviceLang as UiLang) : 'en');
/** Translation target: the device language when we translate into it, otherwise English. */
const detectTrLang = (): Lang => (TR_LANGS.includes(deviceLang as Lang) ? (deviceLang as Lang) : 'en');
export const isTrLang = (l: string): l is Lang => TR_LANGS.includes(l as Lang);

function load(): State {
  const fallback: State = {
    profiles: [],
    activeId: null,
    settings: {
      uiLang: detectUiLang(),
      trLang: detectTrLang(),
      state: null,
      hintSeen: false,
      numbering: '2025',
      vibration: true,
      push: { remindAt: DEFAULT_REMIND_AT, streakAlerts: true, liveAlerts: true },
      pushPromptDismissed: false,
    },
    progress: {},
    queue: {},
    stats: {},
    cards: {},
    cardsDirty: {},
    exams: {},
    examQueue: {},
    vocab: {},
    vocabDirty: {},
    usage: {},
  };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<State>;
    return { ...fallback, ...parsed, settings: { ...fallback.settings, ...parsed.settings } };
  } catch {
    return fallback;
  }
}

let state = load();
const listeners = new Set<() => void>();
let saveTimer: number | undefined;

function persist() {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* storage full or blocked: keep running in memory */
    }
  }, 400);
}
// Another tab saved newer state: adopt it, otherwise this tab's next save would overwrite that tab's progress.
window.addEventListener('storage', (e) => {
  if (e.key !== KEY || !e.newValue) return;
  clearTimeout(saveTimer);
  state = load();
  listeners.forEach((l) => l());
});
window.addEventListener('pagehide', () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
});

export function getState(): State {
  return state;
}

export function setState(update: (s: State) => State) {
  state = update(state);
  persist();
  listeners.forEach((l) => l());
}

/** Plain (non-React) subscription to store changes. */
export function subscribeStore(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Selectors may build new objects; the result is cached until the state itself changes. */
export function useStore<T>(select: (s: State) => T): T {
  const cache = useRef<{ s: State; v: T } | null>(null);
  return useSyncExternalStore(subscribeStore, () => {
    if (cache.current?.s !== state) cache.current = { s: state, v: select(state) };
    return cache.current.v;
  });
}

export function activeProfile(s: State): Profile | null {
  return s.profiles.find((p) => p.id === s.activeId) ?? null;
}

const EMPTY_PROGRESS: Record<string, QProgress> = {};
export function activeProgress(s: State): Record<string, QProgress> {
  return (s.activeId && s.progress[s.activeId]) || EMPTY_PROGRESS;
}

const EMPTY_CARDS: Record<string, CardState> = {};
export function activeCards(s: State): Record<string, CardState> {
  return (s.activeId && s.cards[s.activeId]) || EMPTY_CARDS;
}

const EMPTY_VOCAB: Record<string, VocabWord> = {};
/** The active profile's dictionary, including deletion tombstones (filter on `deleted`). */
export function activeVocab(s: State): Record<string, VocabWord> {
  return (s.activeId && s.vocab[s.activeId]) || EMPTY_VOCAB;
}

const EMPTY_EXAMS: ExamResult[] = [];
export function activeExams(s: State): ExamResult[] {
  return (s.activeId && s.exams[s.activeId]) || EMPTY_EXAMS;
}

export function updateSettings(patch: Partial<Settings>) {
  setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
}
