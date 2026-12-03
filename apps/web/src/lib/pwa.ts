import { useSyncExternalStore } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { VERSION } from '@/lib/version';

const CHECK_EVERY_MS = 5 * 60_000;
const SEEN_VERSION_KEY = 'lid-seen-version';

type UpdateState = { ready: boolean; justUpdatedTo: string | null };
let state: UpdateState = { ready: false, justUpdatedTo: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<UpdateState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

const updateSW = registerSW({
  immediate: true,
  onNeedRefresh: () => set({ ready: true }),
  // Browsers only look for a new service worker on navigation (and at most daily); an installed PWA can
  // stay open for days, so check regularly and whenever the app returns to the foreground.
  onRegisteredSW(_url, registration) {
    if (!registration) return;
    const check = () => {
      if (navigator.onLine && document.visibilityState === 'visible') registration.update().catch(() => {});
    };
    setInterval(check, CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', check);
  },
});

const inSession = () => ['/learn/', '/vocab/cards', '/teach'].some((p) => location.pathname.startsWith(p));

/** Reloads into the new version. */
export const applyUpdate = () => updateSW(true);

// Leaving the app is the one moment a reload can't interrupt anything: apply a waiting update silently.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && state.ready && !inSession()) applyUpdate();
});

// After an update, say so once.
try {
  const seen = localStorage.getItem(SEEN_VERSION_KEY);
  if (seen && seen !== VERSION) state = { ...state, justUpdatedTo: VERSION };
  localStorage.setItem(SEEN_VERSION_KEY, VERSION);
} catch {
  /* storage blocked */
}

export const dismissUpdatedNote = () => set({ justUpdatedTo: null });

export function useUpdate(): UpdateState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

export { inSession };
