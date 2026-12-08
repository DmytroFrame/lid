import { useRef, useSyncExternalStore } from 'react';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { TR_LANGS, UI_LANGS, type Lang, type UiLang } from '@lid/shared/constants';
import { DEFAULT_REMIND_AT } from '@lid/shared/push';
import { platform } from './platform';
import type { VocabWord } from './vocab';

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
  /** Catalog topic sections the learner closed (by topic id); kept across app restarts. */
  catalogCollapsed: Record<string, boolean>;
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

const deviceLang = () => (platform().deviceLang() || 'en').slice(0, 2);
const detectUiLang = (): UiLang => (UI_LANGS.includes(deviceLang() as UiLang) ? (deviceLang() as UiLang) : 'en');
/** Translation target: the device language when we translate into it, otherwise English. */
const detectTrLang = (): Lang => (TR_LANGS.includes(deviceLang() as Lang) ? (deviceLang() as Lang) : 'en');
export const isTrLang = (l: string): l is Lang => TR_LANGS.includes(l as Lang);

export function initialState(): State {
  return {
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
      catalogCollapsed: {},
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
}

function load(): State {
  const fallback = initialState();
  try {
    const raw = platform().storage.get(KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<State>;
    return { ...fallback, ...parsed, settings: { ...fallback.settings, ...parsed.settings } };
  } catch {
    return fallback;
  }
}

/**
 * Zustand vanilla store, created by initCore() once the platform is known. Persistence is debounced:
 * serialising the whole state on every answer would cost more than the answer itself.
 */
let store: StoreApi<State> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | undefined;

const live = () => {
  if (!store) throw new Error('@lid/core: call initCore(platform) before using the store');
  return store;
};

function save() {
  clearTimeout(saveTimer);
  try {
    platform().storage.set(KEY, JSON.stringify(live().getState()));
  } catch {
    /* storage full or blocked: keep running in memory */
  }
}

export function initStore() {
  store = createStore<State>()(() => load());
  store.subscribe(() => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 400);
  });
  const p = platform();
  p.onBeforeExit(save);
  // Another tab saved newer state: adopt it, otherwise this tab's next save would overwrite that tab's progress.
  p.onExternalChange(KEY, () => {
    clearTimeout(saveTimer);
    live().setState(load(), true);
  });
}

/** Writes pending changes now (tests, account deletion). */
export const saveNow = save;

export function getState(): State {
  return live().getState();
}

export function setState(update: (s: State) => State) {
  live().setState(update, true);
}

/** Plain (non-React) subscription to store changes. */
export function subscribeStore(l: () => void) {
  return live().subscribe(l);
}

/** Selectors may build new objects; the result is cached until the state itself changes. */
export function useStore<T>(select: (s: State) => T): T {
  const cache = useRef<{ s: State; v: T } | null>(null);
  return useSyncExternalStore(subscribeStore, () => {
    const state = getState();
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
