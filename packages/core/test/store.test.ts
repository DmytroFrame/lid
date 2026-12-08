import { afterEach, describe, expect, it, vi } from 'vitest';
import { boot, PROFILE, withProfile } from './harness';

afterEach(() => vi.useRealTimers());

describe('store', () => {
  it('starts with device-language defaults', async () => {
    const { store } = await boot({ deviceLang: () => 'uk-UA' });
    const s = store.getState();
    expect(s.settings.uiLang).toBe('uk');
    expect(s.settings.trLang).toBe('uk');
    expect(s.settings.numbering).toBe('2025');
    expect(s.profiles).toEqual([]);
  });

  it('falls back to English for unsupported device languages', async () => {
    const { store } = await boot({ deviceLang: () => 'ja-JP' });
    expect(store.getState().settings.uiLang).toBe('en');
    expect(store.getState().settings.trLang).toBe('en');
  });

  it('loads persisted state and fills in settings added later', async () => {
    const { store } = await boot({}, (mem) =>
      mem.set('lid-state-v1', JSON.stringify({ profiles: [PROFILE], activeId: PROFILE.id, settings: { uiLang: 'de', numbering: '2014' } })),
    );
    const s = store.getState();
    expect(s.activeId).toBe(PROFILE.id);
    expect(s.settings.uiLang).toBe('de');
    expect(s.settings.numbering).toBe('2014');
    expect(s.settings.push.streakAlerts).toBe(true);
    expect(s.vocab).toEqual({});
  });

  it('survives corrupt storage', async () => {
    const { store } = await boot({}, (mem) => mem.set('lid-state-v1', '{oops'));
    expect(store.getState().profiles).toEqual([]);
  });

  it('persists debounced, and immediately before exit', async () => {
    vi.useFakeTimers();
    const { store, fake } = await boot();
    store.updateSettings({ numbering: '2014' });
    expect(fake.mem.get('lid-state-v1')).toBeUndefined();
    vi.advanceTimersByTime(450);
    expect(JSON.parse(fake.mem.get('lid-state-v1')!).settings.numbering).toBe('2014');
    store.updateSettings({ vibration: false });
    fake.fireExit();
    expect(JSON.parse(fake.mem.get('lid-state-v1')!).settings.vibration).toBe(false);
  });

  it('adopts state written by another tab', async () => {
    const { store, fake } = await boot();
    const seen = vi.fn();
    store.subscribeStore(seen);
    fake.mem.set('lid-state-v1', JSON.stringify({ profiles: [PROFILE], activeId: PROFILE.id }));
    fake.fireExternal('lid-state-v1');
    expect(store.activeProfile(store.getState())?.name).toBe('Anna');
    expect(seen).toHaveBeenCalled();
  });

  it('active* selectors return stable empty values', async () => {
    const { store } = await boot();
    expect(store.activeProgress(store.getState())).toBe(store.activeProgress(store.getState()));
    withProfile(store);
    expect(store.activeProfile(store.getState())?.id).toBe(PROFILE.id);
    expect(store.activeCards(store.getState())).toEqual({});
    expect(store.activeExams(store.getState())).toEqual([]);
  });
});

describe('catalog view', () => {
  it('keeps closed sections in settings; session state is plain memory', async () => {
    const { store } = await boot();
    const { catalogSession } = await import('../src/catalogView');
    expect(store.getState().settings.catalogCollapsed).toEqual({});
    store.updateSettings({ catalogCollapsed: { ns: true } });
    expect(store.getState().settings.catalogCollapsed).toEqual({ ns: true });
    catalogSession.query = 'Wahl';
    vi.resetModules();
    const fresh = await import('../src/catalogView');
    expect(fresh.catalogSession.query).toBe('');
  });
});
