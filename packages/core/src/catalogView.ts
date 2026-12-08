import { useCallback } from 'react';
import type { Area } from '@lid/shared/topics';
import { getState, updateSettings, useStore } from './store';

export type CatalogArea = Area | 'land' | 'all';

/**
 * How the learner left the question catalog. Open/closed sections are a setting and survive restarts;
 * search, filter, reveal toggle and scroll position live only in memory, so they last while the app is
 * open (switching tabs, a lesson in between) and start fresh after the app was closed.
 */
export const catalogSession = {
  query: '',
  area: 'all' as CatalogArea,
  reveal: false,
  /** Scroll offset in px (web: window scroll, mobile: list offset). */
  offset: 0,
  /** How many questions the web had rendered, so the restored offset exists again. */
  rendered: 0,
};

const EMPTY: Record<string, boolean> = {};

/** Closed sections plus a toggle; persisted in settings. */
export function useCatalogCollapsed(): [Record<string, boolean>, (id: string) => void] {
  const collapsed = useStore((s) => s.settings.catalogCollapsed ?? EMPTY);
  const toggle = useCallback((id: string) => {
    const cur = getState().settings.catalogCollapsed ?? {};
    const next = { ...cur };
    if (next[id]) delete next[id];
    else next[id] = true;
    updateSettings({ catalogCollapsed: next });
  }, []);
  return [collapsed, toggle];
}
