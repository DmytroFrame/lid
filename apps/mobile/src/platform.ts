import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { getLocales } from 'react-native-localize';
import { createMMKV } from 'react-native-mmkv';
import type { Platform } from '@lid/core/platform';
import { loadQuestionsJson, TR_CHUNKS } from './data';

type Questions = Awaited<ReturnType<Platform['loadQuestions']>>;
type TranslationChunk = Awaited<ReturnType<Platform['loadTranslationChunk']>>;

export const mmkv = createMMKV({ id: 'lid' });

// NetInfo is async; keep the last known state so isOnline() can stay synchronous.
let online = true;
const onlineListeners = new Set<() => void>();
NetInfo.addEventListener((state) => {
  // isInternetReachable is null while unknown; treat that as connected.
  const next = state.isConnected !== false && state.isInternetReachable !== false;
  const cameBack = next && !online;
  online = next;
  if (cameBack) onlineListeners.forEach((cb) => cb());
});

const isActive = (s: string | null | undefined) => s === 'active';

export const nativePlatform: Platform = {
  storage: {
    get: (key) => mmkv.getString(key) ?? null,
    set: (key, value) => mmkv.set(key, value),
    remove: (key) => {
      mmkv.remove(key);
    },
  },
  apiBase: 'https://lid-dframe.pages.dev',
  liveUrl: 'wss://lid-dframe.pages.dev/api/live',
  deviceLang: () => getLocales()[0]?.languageTag ?? 'en',
  isOnline: () => online,
  onOnline(cb) {
    onlineListeners.add(cb);
    return () => onlineListeners.delete(cb);
  },
  isForeground: () => isActive(AppState.currentState),
  onForegroundChange(cb) {
    let last = isActive(AppState.currentState);
    const sub = AppState.addEventListener('change', (s) => {
      const fg = isActive(s);
      if (fg !== last) cb((last = fg));
    });
    return () => sub.remove();
  },
  onBeforeExit(cb) {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background' || s === 'inactive') cb();
    });
    return () => sub.remove();
  },
  // A single process owns the MMKV instance here, so nothing external ever changes it.
  onExternalChange: () => () => {},
  loadQuestions: async () => loadQuestionsJson() as Questions,
  async loadTranslationChunk(lang, chunk) {
    const load = TR_CHUNKS[lang]?.[chunk];
    if (!load) throw new Error(`No bundled translation chunk ${lang}/${chunk}`);
    return load() as TranslationChunk;
  },
};
