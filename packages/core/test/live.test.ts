import { afterEach, describe, expect, it, vi } from 'vitest';
import { boot, PROFILE, withProfile } from './harness';

class FakeSocket {
  static OPEN = 1;
  static all: FakeSocket[] = [];
  readyState = 0;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;
  constructor(public url: string) {
    FakeSocket.all.push(this);
  }
  send(d: string) {
    this.sent.push(d);
  }
  close() {
    this.readyState = 3;
    this.onclose?.({ code: 1000 });
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  FakeSocket.all = [];
});

describe('live', () => {
  it('connects to the platform URL, authenticates, follows state and closes in the background', async () => {
    vi.stubGlobal('WebSocket', FakeSocket);
    const { store, fake } = await boot();
    withProfile(store);
    const live = await import('../src/live');
    live.startLive();
    const ws = FakeSocket.all[0];
    expect(ws.url).toBe('wss://test.local/api/live');
    ws.open();
    expect(JSON.parse(ws.sent[0])).toEqual({ t: 'hello', token: `${PROFILE.id}.${PROFILE.secret}` });
    ws.onmessage?.({ data: JSON.stringify({ t: 'state', state: { phase: 'question' } }) });
    fake.fireForeground(false);
    expect(ws.readyState).toBe(3);
    fake.fireForeground(true);
    expect(FakeSocket.all).toHaveLength(2);
  });

  it('does not connect while offline or without a profile', async () => {
    vi.stubGlobal('WebSocket', FakeSocket);
    const { store, fake } = await boot();
    const live = await import('../src/live');
    live.startLive();
    expect(FakeSocket.all).toHaveLength(0);
    fake.state.online = false;
    withProfile(store);
    expect(FakeSocket.all).toHaveLength(0);
    fake.state.online = true;
    fake.fireOnline();
    expect(FakeSocket.all).toHaveLength(1);
  });
});
