/**
 * Small persistent key/value cache in localStorage for AI results (word translations, question
 * translations, memory hints). The server caches these in D1 too; this avoids even the request.
 */
export function persistentCache<T>(name: string, max: number) {
  const key = `lid-cache-${name}`;
  let data: Record<string, T> = {};
  try {
    data = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, T>;
  } catch {
    data = {};
  }
  let timer: number | undefined;
  const save = () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      const keys = Object.keys(data);
      // Insertion order is preserved, so the oldest entries go first.
      for (const k of keys.slice(0, Math.max(0, keys.length - max))) delete data[k];
      try {
        localStorage.setItem(key, JSON.stringify(data));
      } catch {
        /* storage full: keep in memory only */
      }
    }, 300);
  };
  return {
    get: (k: string): T | undefined => data[k],
    set: (k: string, v: T) => {
      delete data[k];
      data[k] = v;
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
