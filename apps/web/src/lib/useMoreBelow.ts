import { useEffect, useRef, useState } from 'react';

/**
 * True while there is content hidden below the sticky bottom bar. Put the returned ref on an empty
 * element at the very end of the scrollable content; `footerPx` is roughly the height of the bar.
 */
export function useMoreBelow(deps: unknown[], footerPx = 120) {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setMore(!entry.isIntersecting), {
      rootMargin: `0px 0px -${footerPx}px 0px`,
    });
    io.observe(el);
    return () => io.disconnect();
  }, deps);
  return [ref, more] as const;
}

export const scrollDown = () => window.scrollBy({ top: window.innerHeight * 0.6, behavior: 'smooth' });
