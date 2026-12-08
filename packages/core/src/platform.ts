import type { Lang } from '@lid/shared/constants';
import type { Question, QuestionTr } from './questions';

/** Synchronous key/value storage: localStorage on the web, MMKV in React Native. */
export interface KeyValueStorage {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

/**
 * Everything core needs from the host platform. Core never touches window, document, navigator,
 * localStorage or location directly; the web and React Native apps each pass their implementation
 * to `initCore()` before rendering.
 */
export interface Platform {
  storage: KeyValueStorage;
  /** Origin the API lives on: '' on the web (same origin), 'https://lid-dframe.pages.dev' in the app. */
  apiBase: string;
  /** WebSocket URL of the live-test room, e.g. 'wss://lid-dframe.pages.dev/api/live'. */
  liveUrl: string;
  /** BCP 47 device language, e.g. 'uk-UA'. */
  deviceLang(): string;
  isOnline(): boolean;
  /** Calls back when the network comes back. Returns an unsubscribe function. */
  onOnline(cb: () => void): () => void;
  /** Whether the app is visible / in the foreground. */
  isForeground(): boolean;
  onForegroundChange(cb: (foreground: boolean) => void): () => void;
  /** Last chance to persist state (pagehide / app going to background). */
  onBeforeExit(cb: () => void): () => void;
  /** Another tab or process changed `key` in storage (web only; React Native may never call back). */
  onExternalChange(key: string, cb: () => void): () => void;
  /** The 460 questions: fetched on the web, bundled in the app. */
  loadQuestions(): Promise<Question[]>;
  /** A prebuilt translation chunk (TR_CHUNK questions) for a language. */
  loadTranslationChunk(lang: Lang, chunk: number): Promise<Record<string, QuestionTr>>;
}

let current: Platform | null = null;

export function setPlatform(p: Platform) {
  current = p;
}

export function platform(): Platform {
  if (!current) throw new Error('@lid/core: call initCore(platform) before using core');
  return current;
}
