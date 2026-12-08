import { afterEach, describe, expect, it, vi } from 'vitest';
import { boot, fakeFetch, PROFILE, stats, withProfile } from './harness';

afterEach(() => vi.unstubAllGlobals());

describe('account', () => {
  it('creates a profile on the device and registers it', async () => {
    const { store, account } = await boot();
    const calls = fakeFetch(() => ({ body: { ok: true } }));
    const p = await account.createProfile({ name: 'Boris', emoji: '🐻', color: 2 });
    expect(p.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(p.secret).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(calls[0]).toMatchObject({ method: 'POST', path: '/api/users' });
    expect(store.getState().activeId).toBe(p.id);
    expect(account.recoveryCode(p)).toBe(`${p.id}.${p.secret}`);
  });

  it('restores from a recovery code and pulls progress', async () => {
    const { store, account } = await boot();
    const calls = fakeFetch((u) =>
      u.pathname === '/api/me'
        ? { body: stats({ name: 'Anna', emoji: '🦊', color: 1 }) }
        : { body: { progress: { '1': { c: 1, w: 0, box: 1, last: 1, lastOk: true } }, cards: {}, exams: [], vocab: [], usage: { answers: 1, translated: 0 } } },
    );
    const p = await account.restoreProfile(` ${PROFILE.id}.${PROFILE.secret} `);
    expect(p).toMatchObject({ id: PROFILE.id, name: 'Anna' });
    expect(calls.map((c) => c.path.split('?')[0])).toEqual(['/api/me', '/api/progress']);
    expect(store.getState().progress[PROFILE.id]['1'].c).toBe(1);
    await expect(account.restoreProfile('garbage')).rejects.toThrow();
  });

  it('removeProfile drops all of its data and switches to another profile', async () => {
    const { store, account } = await boot();
    const other = { ...PROFILE, id: 'other' };
    store.setState((s) => ({
      ...s,
      profiles: [PROFILE, other],
      activeId: PROFILE.id,
      progress: { [PROFILE.id]: {}, other: {} },
      vocab: { [PROFILE.id]: {} },
    }));
    account.removeProfile(PROFILE.id);
    const s = store.getState();
    expect(s.activeId).toBe('other');
    expect(Object.keys(s.progress)).toEqual(['other']);
    expect(s.vocab).toEqual({});
  });

  it('random identities use the avatar sets', async () => {
    const { account } = await boot();
    const { AVATAR_EMOJIS, AVATAR_COLORS } = await import('@lid/shared/constants');
    for (let i = 0; i < 20; i++) {
      const id = account.randomIdentity();
      expect(AVATAR_EMOJIS).toContain(id.emoji);
      expect(id.color).toBeLessThan(AVATAR_COLORS.length);
      expect(id.name).toMatch(/^\S+ \S+$/);
    }
  });
});

describe('vocab', () => {
  it('splits articles and derives gender', async () => {
    const { vocab } = await boot();
    expect(vocab.splitArticle('Die Wahl')).toEqual({ article: 'die', base: 'Wahl' });
    expect(vocab.splitArticle('wählen')).toEqual({ article: null, base: 'wählen' });
    expect(vocab.genderOf('das Gesetz')).toBe('n');
    expect(vocab.genderOf('der Staat', 'pl')).toBe('pl');
    expect(vocab.vocabId('uk', 'die Wahl')).toBe('uk:wahl');
  });

  it('add, review and remove (tombstone) mark entries for upload', async () => {
    const { store, vocab } = await boot();
    fakeFetch(() => undefined);
    withProfile(store);
    vocab.addWord({ word: 'die Wahl', translation: 'вибори', lang: 'uk', qid: '5' });
    const id = 'uk:wahl';
    let w = store.getState().vocab[PROFILE.id][id];
    expect(w).toMatchObject({ gender: 'f', box: 0, deleted: false, qid: '5' });
    vocab.reviewWord(id, true);
    expect(store.getState().vocab[PROFILE.id][id].box).toBe(1);
    // Re-adding keeps the learning progress.
    vocab.addWord({ word: 'die Wahl', translation: 'вибори (ж.)', lang: 'uk' });
    expect(store.getState().vocab[PROFILE.id][id]).toMatchObject({ box: 1, translation: 'вибори (ж.)' });
    vocab.removeWord(id);
    w = store.getState().vocab[PROFILE.id][id];
    expect(w.deleted).toBe(true);
    expect(store.getState().vocabDirty[PROFILE.id]).toEqual([id]);
  });
});
