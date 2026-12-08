import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { vi } from 'vitest';
import type { Platform } from '../src/platform';
import type { Question } from '../src/questions';

const dataDir = fileURLToPath(new URL('../../../apps/web/public/data/', import.meta.url));
export const QUESTIONS = JSON.parse(readFileSync(`${dataDir}questions.json`, 'utf8')) as Question[];

/** In-memory platform with switches the tests flip (online, foreground) and hooks they can fire. */
export function fakePlatform(over: Partial<Platform> = {}) {
  const mem = new Map<string, string>();
  const online = new Set<() => void>();
  const fg = new Set<(v: boolean) => void>();
  const exit = new Set<() => void>();
  const ext = new Map<string, () => void>();
  const state = { online: true, foreground: true };
  const p: Platform = {
    storage: { get: (k) => mem.get(k) ?? null, set: (k, v) => void mem.set(k, v), remove: (k) => void mem.delete(k) },
    apiBase: 'https://test.local',
    liveUrl: 'wss://test.local/api/live',
    deviceLang: () => 'uk-UA',
    isOnline: () => state.online,
    onOnline: (cb) => (online.add(cb), () => online.delete(cb)),
    isForeground: () => state.foreground,
    onForegroundChange: (cb) => (fg.add(cb), () => fg.delete(cb)),
    onBeforeExit: (cb) => (exit.add(cb), () => exit.delete(cb)),
    onExternalChange: (k, cb) => (ext.set(k, cb), () => ext.delete(k)),
    loadQuestions: async () => QUESTIONS,
    loadTranslationChunk: async (lang, chunk) => JSON.parse(readFileSync(`${dataDir}tr/${lang}/${chunk}.json`, 'utf8')),
    ...over,
  };
  return {
    platform: p,
    mem,
    state,
    fireOnline: () => online.forEach((cb) => cb()),
    fireForeground: (v: boolean) => fg.forEach((cb) => cb(v)),
    fireExit: () => exit.forEach((cb) => cb()),
    fireExternal: (k: string) => ext.get(k)?.(),
  };
}

type Route = (url: URL, init: { method: string; body?: unknown; auth?: string | null }) => { status?: number; body?: unknown } | undefined;

/** Replaces global fetch with a router; records every call. */
export function fakeFetch(route: Route) {
  const calls: { method: string; path: string; body?: unknown; auth?: string | null }[] = [];
  const fn = vi.fn(async (url: string, init: RequestInit = {}) => {
    const u = new URL(url);
    const headers = new Headers(init.headers);
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    const method = init.method ?? 'GET';
    calls.push({ method, path: u.pathname + u.search, body, auth: headers.get('Authorization') });
    const res = route(u, { method, body, auth: headers.get('Authorization') });
    if (!res) throw new TypeError('network down');
    return new Response(JSON.stringify(res.body ?? {}), { status: res.status ?? 200 });
  });
  vi.stubGlobal('fetch', fn);
  return calls;
}

export const stats = (over = {}) => ({
  id: 'u', name: 'A', emoji: '🦊', color: 0, total: 0, wrong: 0, streak: 0, bestStreak: 0, todayCount: 0, role: 'student', ...over,
});

/** Fresh copies of the core modules on a fake platform (module state does not leak between tests). */
export async function boot(over: Partial<Platform> = {}, seed?: (mem: Map<string, string>) => void) {
  vi.resetModules();
  const fake = fakePlatform(over);
  seed?.(fake.mem);
  const platformMod = await import('../src/platform');
  platformMod.setPlatform(fake.platform);
  const store = await import('../src/store');
  store.initStore();
  const sync = await import('../src/sync');
  const account = await import('../src/account');
  const vocab = await import('../src/vocab');
  const questions = await import('../src/questions');
  return { fake, store, sync, account, vocab, questions };
}

export const PROFILE = { id: '11111111-1111-4111-8111-111111111111', secret: 's3cret', name: 'Anna', emoji: '🦊', color: 1 };

export function withProfile(store: typeof import('../src/store')) {
  store.setState((s) => ({ ...s, profiles: [PROFILE], activeId: PROFILE.id }));
}
