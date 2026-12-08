import { platform } from './platform';

/**
 * Small persistent key/value cache in device storage for AI results (word translations, question
 * translations, memory hints). The server caches these in D1 too; this avoids even the request.
 */
export function persistentCache<T>(name: string, max: number) {
  const key = `lid-cache-${name}`;
  // Read lazily: the cache objects are created at import time, before initCore() provides storage.
  let data: Record<string, T> | null = null;
  const all = (): Record<string, T> => {
    if (data) return data;
    try {
      data = JSON.parse(platform().storage.get(key) ?? '{}') as Record<string, T>;
    } catch {
      data = {};
    }
    return data;
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const save = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const d = all();
      const keys = Object.keys(d);
      // Insertion order is preserved, so the oldest entries go first.
      for (const k of keys.slice(0, Math.max(0, keys.length - max))) delete d[k];
      try {
        platform().storage.set(key, JSON.stringify(d));
      } catch {
        /* storage full: keep in memory only */
      }
    }, 300);
  };
  return {
    get: (k: string): T | undefined => all()[k],
    set: (k: string, v: T) => {
      const d = all();
      delete d[k];
      d[k] = v;
      save();
    },
  };
}

/** Fetch through the persistent cache; failed requests are not cached. */
export function cachedFetch<T>(cache: ReturnType<typeof persistentCache<T>>, key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit !== undefined) return Promise.resolve(hit);
  return load().then((v) => {
    cache.set(key, v);
    return v;
  });
}
