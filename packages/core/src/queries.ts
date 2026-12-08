import { focusManager, onlineManager, QueryClient, useQuery } from '@tanstack/react-query';
import type { Lang } from '@lid/shared/constants';
import { localDay } from '@lid/shared/dates';
import { api } from './api';
import { cachedFetch, persistentCache } from './cache';
import { platform } from './platform';
import { loadHint, loadTranslation } from './questions';
import { useStore } from './store';
import { flush } from './sync';
import type { Gender } from './vocab';

/**
 * Server data (ranking, AI translations and hints) through TanStack Query, shared by web and mobile.
 * Learning state stays in the Zustand store; this is only for read-mostly data from the API.
 */
export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: 1, staleTime: 60_000, gcTime: 30 * 60_000, networkMode: 'offlineFirst', refetchOnWindowFocus: false },
    },
  });
}

/** Lets TanStack Query see the network and foreground state the same way core does. Called by initCore. */
export function bindQueryManagers() {
  const p = platform();
  onlineManager.setEventListener((setOnline) => {
    setOnline(p.isOnline());
    return p.onOnline(() => setOnline(true));
  });
  focusManager.setEventListener((setFocused) => p.onForegroundChange((fg) => setFocused(fg)));
}

export function useLeaderboard(period: 'week' | 'all') {
  const me = useStore((s) => s.activeId);
  const day = localDay();
  return useQuery({
    queryKey: ['leaderboard', period, day, me],
    // Upload queued answers first so the user sees their own up-to-date position.
    queryFn: () => flush().then(() => api.leaderboard(period, day, me ?? undefined)),
    staleTime: 30_000,
  });
}

/** Question translation with explanation (prebuilt chunk or AI). */
export function useQuestionTranslation(lang: Lang, qid: string, enabled = true) {
  return useQuery({ queryKey: ['qtr', lang, qid], queryFn: () => loadTranslation(lang, qid), enabled, staleTime: Infinity });
}

/** AI memory aid; `enabled` turns true when the learner asks for it. */
export function useHint(lang: Lang, qid: string, enabled: boolean) {
  return useQuery({ queryKey: ['hint', lang, qid], queryFn: () => loadHint(lang, qid), enabled, staleTime: Infinity });
}

export type WordTranslation = { t: string; lemma?: string; g?: Gender };
// "word3": entries include the validated noun gender (older ones are ignored).
const wordStore = persistentCache<WordTranslation>('word3', 3000);

/** Translation of one word in the context of a question, cached on the device. */
export function translateWord(lang: Lang, qid: string, word: string): Promise<WordTranslation> {
  return cachedFetch(wordStore, `${lang}|${qid}|${word}`, () => api.translateWord(lang, qid, word));
}

export function useWordTranslation(lang: Lang, qid: string, word: string | null) {
  return useQuery({
    queryKey: ['word', lang, qid, word],
    queryFn: () => translateWord(lang, qid, word!),
    enabled: !!word,
    staleTime: Infinity,
  });
}
