import { afterEach, describe, expect, it, vi } from 'vitest';
import { boot } from './harness';

afterEach(() => vi.useRealTimers());

describe('persistentCache', () => {
  it('stores, trims oldest beyond max, and reloads from storage', async () => {
    vi.useFakeTimers();
    const { fake } = await boot();
    const { persistentCache, cachedFetch } = await import('../src/cache');
    const c = persistentCache<string>('t', 3);
    for (const k of ['a', 'b', 'c', 'd']) c.set(k, k.toUpperCase());
    vi.advanceTimersByTime(400);
    expect(Object.keys(JSON.parse(fake.mem.get('lid-cache-t')!))).toEqual(['b', 'c', 'd']);
    const load = vi.fn(async () => 'X');
    expect(await cachedFetch(c, 'c', load)).toBe('C');
    expect(load).not.toHaveBeenCalled();
    expect(await cachedFetch(c, 'z', load)).toBe('X');
    const failing = vi.fn(async () => Promise.reject(new Error('x')));
    await expect(cachedFetch(c, 'f', failing)).rejects.toThrow();
    expect(c.get('f')).toBeUndefined();
  });
});
