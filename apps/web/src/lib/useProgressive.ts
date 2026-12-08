import { useEffect, useRef, useState } from 'react';

/**
 * Renders long lists in pages: starts with `step` items and adds another page whenever the sentinel
 * (an empty element after the list, given the returned callback ref) comes within one screen of the
 * viewport. Resets when `resetKey` changes. `initial` lets a screen come back with as many items as it had.
 */
export function useProgressive(step: number, resetKey: unknown, initial = step) {
  const [limit, setLimit] = useState(Math.max(step, initial));
  // A callback ref: the sentinel may mount later (e.g. after data loads), which must re-attach the observer.
  const [sentinel, setSentinel] = useState<HTMLDivElement | null>(null);

  const firstKey = useRef(resetKey);
  useEffect(() => {
    if (resetKey === firstKey.current) return;
    firstKey.current = resetKey;
    setLimit(step);
  }, [resetKey, step]);

  useEffect(() => {
    if (!sentinel) return;
    const io = new IntersectionObserver(([entry]) => entry.isIntersecting && setLimit((l) => l + step), {
      rootMargin: '0px 0px 100% 0px',
    });
    io.observe(sentinel);
    return () => io.disconnect();
  }, [sentinel, step, limit]);

  return [limit, setSentinel] as const;
}
