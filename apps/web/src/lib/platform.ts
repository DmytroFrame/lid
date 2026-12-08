import type { Platform } from '@lid/core/platform';
import type { Question, QuestionTr } from '@lid/core/questions';

const json = <T,>(url: string) =>
  fetch(url).then((r) => {
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    return r.json() as Promise<T>;
  });

/** Browser implementation of the core platform contract. */
export const webPlatform: Platform = {
  storage: {
    get: (k) => localStorage.getItem(k),
    set: (k, v) => localStorage.setItem(k, v),
    remove: (k) => localStorage.removeItem(k),
  },
  apiBase: '',
  liveUrl: `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/live`,
  deviceLang: () => navigator.language || 'en',
  isOnline: () => navigator.onLine,
  onOnline: (cb) => {
    window.addEventListener('online', cb);
    return () => window.removeEventListener('online', cb);
  },
  isForeground: () => document.visibilityState === 'visible',
  onForegroundChange: (cb) => {
    const h = () => cb(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', h);
    return () => document.removeEventListener('visibilitychange', h);
  },
  onBeforeExit: (cb) => {
    window.addEventListener('pagehide', cb);
    return () => window.removeEventListener('pagehide', cb);
  },
  onExternalChange: (key, cb) => {
    const h = (e: StorageEvent) => e.key === key && e.newValue && cb();
    window.addEventListener('storage', h);
    return () => window.removeEventListener('storage', h);
  },
  loadQuestions: () => json<Question[]>('/data/questions.json'),
  loadTranslationChunk: (lang, chunk) => json<Record<string, QuestionTr>>(`/data/tr/${lang}/${chunk}.json`),
};
