import { afterEach, describe, expect, it, vi } from 'vitest';
import { localDay, addDays } from '@lid/shared/dates';
import { boot, fakeFetch, PROFILE, stats, withProfile } from './harness';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('answers', () => {
  it('recordAnswer updates progress and queues the answer', async () => {
    const { store, sync } = await boot();
    fakeFetch(() => undefined);
    withProfile(store);
    sync.recordAnswer('1', 3, true);
    sync.recordAnswer('1', 0, false);
    sync.recordAnswer('1', 3, true);
    const s = store.getState();
    expect(s.progress[PROFILE.id]['1']).toMatchObject({ c: 2, w: 1, box: 1, lastOk: true });
    expect(s.queue[PROFILE.id]).toHaveLength(3);
    expect(s.queue[PROFILE.id][0]).toMatchObject({ qid: '1', choice: 3, ok: true, day: localDay() });
    expect(s.queue[PROFILE.id][0].id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('box grows to 5 and resets on a mistake', async () => {
    const { store, sync } = await boot();
    fakeFetch(() => undefined);
    withProfile(store);
    for (let i = 0; i < 7; i++) sync.recordAnswer('2', 0, true);
    expect(store.getState().progress[PROFILE.id]['2'].box).toBe(5);
    sync.recordAnswer('2', 1, false);
    expect(store.getState().progress[PROFILE.id]['2'].box).toBe(0);
  });

  it('does nothing without a profile', async () => {
    const { store, sync } = await boot();
    sync.recordAnswer('1', 0, true);
    expect(store.getState().queue).toEqual({});
  });

  it('marks answers given with a translation', async () => {
    const { store, sync } = await boot();
    fakeFetch(() => undefined);
    withProfile(store);
    const { noteTranslation } = await import('../src/trUsage');
    noteTranslation('7');
    sync.recordAnswer('7', 0, true);
    sync.recordAnswer('7', 0, true);
    const q = store.getState().queue[PROFILE.id];
    expect(q.map((a) => a.tr)).toEqual([true, false]);
  });
});

describe('flush', () => {
  it('uploads the queue with auth, clears it and stores server stats', async () => {
    const { store, sync } = await boot();
    const calls = fakeFetch((u) => (u.pathname === '/api/answers' ? { body: { accepted: 2, user: stats({ total: 2, streak: 3, todayCount: 2 }) } } : { body: stats({ total: 2, streak: 3, todayCount: 2 }) }));
    withProfile(store);
    sync.recordAnswer('1', 3, true);
    sync.recordAnswer('2', 0, false);
    await sync.flush();
    const post = calls.find((c) => c.path === '/api/answers')!;
    expect(post.auth).toBe(`Bearer ${PROFILE.id}.${PROFILE.secret}`);
    expect((post.body as { answers: unknown[] }).answers).toHaveLength(2);
    expect(store.getState().queue[PROFILE.id]).toEqual([]);
    expect(store.getState().stats[PROFILE.id]).toMatchObject({ total: 2, streak: 3, day: localDay() });
  });

  it('uses the platform API base', async () => {
    const { store, sync } = await boot({ apiBase: 'https://example.app' });
    const urls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (urls.push(url), new Response(JSON.stringify(stats())))));
    withProfile(store);
    await sync.refreshStats();
    expect(urls[0]).toMatch(/^https:\/\/example\.app\/api\/me\?day=/);
  });

  it('keeps the queue when offline or when the network fails', async () => {
    const { store, sync, fake } = await boot();
    const calls = fakeFetch(() => undefined);
    withProfile(store);
    sync.recordAnswer('1', 3, true);
    fake.state.online = false;
    await sync.flush();
    expect(calls).toHaveLength(0);
    fake.state.online = true;
    await sync.flush();
    expect(store.getState().queue[PROFILE.id]).toHaveLength(1);
  });

  it('drops a batch the server rejects as malformed (400)', async () => {
    const { store, sync } = await boot();
    fakeFetch((u) => (u.pathname === '/api/answers' ? { status: 400, body: 'bad' } : { body: stats() }));
    withProfile(store);
    sync.recordAnswer('999', 0, true);
    await sync.flush();
    expect(store.getState().queue[PROFILE.id]).toEqual([]);
  });

  it('keeps answers of a deleted account (401) without retry storms', async () => {
    const { store, sync } = await boot();
    const calls = fakeFetch(() => ({ status: 401, body: 'nope' }));
    withProfile(store);
    sync.recordAnswer('1', 0, true);
    await sync.flush();
    expect(store.getState().queue[PROFILE.id]).toHaveLength(1);
    expect(calls.filter((c) => c.path === '/api/answers')).toHaveLength(1);
  });

  it('uploads in batches of 50', async () => {
    vi.useFakeTimers();
    const { store, sync } = await boot();
    const sizes: number[] = [];
    fakeFetch((u, i) => {
      if (u.pathname === '/api/answers') sizes.push((i.body as { answers: unknown[] }).answers.length);
      return { body: u.pathname === '/api/answers' ? { accepted: 1, user: stats() } : stats() };
    });
    withProfile(store);
    for (let i = 0; i < 120; i++) sync.recordAnswer(String((i % 300) + 1), 0, true);
    await sync.flush();
    await vi.advanceTimersByTimeAsync(1000);
    expect(sizes).toEqual([50, 50, 20]);
    expect(store.getState().queue[PROFILE.id]).toEqual([]);
  });

  it('uploads exams, flashcards and dictionary changes', async () => {
    const { store, sync, vocab } = await boot();
    const calls = fakeFetch((u) => ({ body: u.pathname === '/api/exams' ? { ok: true, score: 1 } : stats() }));
    withProfile(store);
    sync.recordExam([{ qid: '1', choice: 3, correct: true }, { qid: '2', choice: 0, correct: false }], 600);
    sync.reviewCard('5', true);
    vocab.addWord({ word: 'die Wahl', translation: 'вибори', lang: 'uk' });
    await sync.flush();
    const paths = calls.map((c) => c.path);
    expect(paths).toContain('/api/exams');
    expect(paths).toContain('/api/cards');
    expect(paths).toContain('/api/vocab');
    const s = store.getState();
    expect(s.examQueue[PROFILE.id]).toEqual([]);
    expect(s.cardsDirty[PROFILE.id]).toEqual([]);
    expect(s.vocabDirty[PROFILE.id]).toEqual([]);
    expect(s.exams[PROFILE.id][0]).toMatchObject({ score: 1, total: 33, durationS: 600, wrong: ['2'] });
  });

  it('flushes when the network returns and when the app comes to the foreground', async () => {
    vi.useFakeTimers();
    const { store, sync, fake } = await boot();
    const calls = fakeFetch(() => ({ body: { accepted: 1, user: stats() } }));
    sync.startSync();
    withProfile(store);
    sync.recordAnswer('1', 0, true);
    fake.fireOnline();
    await vi.advanceTimersByTimeAsync(300);
    expect(calls.some((c) => c.path === '/api/answers')).toBe(true);
    sync.recordAnswer('2', 0, true);
    fake.fireForeground(true);
    await vi.advanceTimersByTimeAsync(300);
    expect(calls.filter((c) => c.path === '/api/answers')).toHaveLength(2);
  });
});

describe('displayStats', () => {
  it('adds pending answers and extends the streak when today reaches the goal', async () => {
    const { store, sync } = await boot();
    fakeFetch(() => undefined);
    withProfile(store);
    const today = localDay();
    store.setState((s) => ({ ...s, stats: { [PROFILE.id]: { total: 100, wrong: 10, streak: 4, bestStreak: 4, todayCount: 8, day: today } } }));
    for (let i = 0; i < 3; i++) sync.recordAnswer(String(i + 1), 0, i !== 0);
    const d = sync.displayStats(store.getState());
    expect(d).toMatchObject({ total: 103, wrong: 11, todayCount: 11, streak: 5, bestStreak: 5, pending: 3 });
  });

  it('keeps yesterday’s streak only if yesterday met the goal', async () => {
    const { store, sync } = await boot();
    withProfile(store);
    const yesterday = addDays(localDay(), -1);
    store.setState((s) => ({ ...s, stats: { [PROFILE.id]: { total: 5, wrong: 0, streak: 2, bestStreak: 6, todayCount: 10, day: yesterday } } }));
    expect(sync.displayStats(store.getState())).toMatchObject({ streak: 2, todayCount: 0, bestStreak: 6 });
    store.setState((s) => ({ ...s, stats: { [PROFILE.id]: { ...s.stats[PROFILE.id], todayCount: 3 } } }));
    expect(sync.displayStats(store.getState()).streak).toBe(0);
    expect(sync.accuracy(0, 0)).toBe('–');
    expect(sync.accuracy(12, 1)).toBe('91.7%');
  });
});

describe('pullProgress', () => {
  it('merges the server copy: newest wins per question, exams deduplicated', async () => {
    const { store, sync } = await boot();
    withProfile(store);
    const now = Date.now();
    store.setState((s) => ({
      ...s,
      progress: { [PROFILE.id]: { '1': { c: 1, w: 0, box: 1, last: now, lastOk: true }, '2': { c: 0, w: 1, box: 0, last: now - 1000, lastOk: false } } },
      exams: { [PROFILE.id]: [{ id: 'e1', ts: now - 10, score: 20, total: 33, durationS: 1, wrong: [] }] },
    }));
    fakeFetch(() => ({
      body: {
        progress: { '1': { c: 9, w: 9, box: 0, last: now - 5000, lastOk: false }, '2': { c: 3, w: 1, box: 3, last: now, lastOk: true } },
        cards: { '3': { box: 2, due: now, updated: now } },
        exams: [{ id: 'e1', ts: now - 10, score: 20, total: 33, durationS: 1, wrong: [] }, { id: 'e2', ts: now, score: 30, total: 33, durationS: 1, wrong: [] }],
        vocab: [],
        usage: { answers: 5, translated: 1 },
      },
    }));
    await sync.pullProgress({ force: true });
    const s = store.getState();
    expect(s.progress[PROFILE.id]['1'].c).toBe(1);
    expect(s.progress[PROFILE.id]['2'].c).toBe(3);
    expect(s.cards[PROFILE.id]['3'].box).toBe(2);
    expect(s.exams[PROFILE.id].map((e) => e.id)).toEqual(['e2', 'e1']);
    expect(s.usage[PROFILE.id]).toEqual({ answers: 5, translated: 1 });
  });

  it('pulls at most every 6 hours unless forced', async () => {
    const { store, sync } = await boot();
    withProfile(store);
    const calls = fakeFetch(() => ({ body: { progress: {}, cards: {}, exams: [], vocab: [], usage: { answers: 0, translated: 0 } } }));
    await sync.pullProgress();
    await sync.pullProgress();
    expect(calls).toHaveLength(1);
    await sync.pullProgress({ force: true });
    expect(calls).toHaveLength(2);
  });
});

describe('flashcards', () => {
  it('reviewCard follows the interval ladder', async () => {
    const { store, sync } = await boot();
    fakeFetch(() => undefined);
    withProfile(store);
    const t0 = Date.now();
    sync.reviewCard('9', true);
    sync.reviewCard('9', true);
    let c = store.getState().cards[PROFILE.id]['9'];
    expect(c.box).toBe(2);
    expect(c.due - t0).toBeGreaterThanOrEqual(3 * 86400_000 - 1000);
    sync.reviewCard('9', false);
    c = store.getState().cards[PROFILE.id]['9'];
    expect(c.box).toBe(0);
    expect(store.getState().cardsDirty[PROFILE.id]).toEqual(['9']);
  });
});
