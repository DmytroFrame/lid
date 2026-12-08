import { useSyncExternalStore } from 'react';
import type { LiveCommand, LiveMessage, LiveState } from '@lid/shared/live';
import { platform } from './platform';
import { activeProfile, getState, subscribeStore } from './store';

type Snapshot = { state: LiveState | null; connected: boolean; error: string | null };

let snapshot: Snapshot = { state: null, connected: false, error: null };
const listeners = new Set<() => void>();
let ws: WebSocket | null = null;
let profileId: string | null = null;
/** The role is fixed when the socket authenticates, so a promotion to teacher needs a fresh connection. */
let role: string | undefined;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let pingTimer: ReturnType<typeof setInterval> | undefined;
let backoff = 1000;

function set(patch: Partial<Snapshot>) {
  snapshot = { ...snapshot, ...patch };
  listeners.forEach((l) => l());
}

/**
 * One WebSocket to the live-test room while the app is visible. Closed in the background (phones would
 * kill it anyway) and reopened when the app comes back, the network returns or the profile changes.
 */
function connect() {
  const profile = activeProfile(getState());
  const p = platform();
  if (ws || !profile || !p.isForeground() || !p.isOnline()) return;
  profileId = profile.id;
  const socket = new WebSocket(p.liveUrl);
  ws = socket;
  socket.onopen = () => {
    backoff = 1000;
    socket.send(JSON.stringify({ t: 'hello', token: `${profile.id}.${profile.secret}` } satisfies LiveCommand));
    clearInterval(pingTimer);
    pingTimer = setInterval(() => socket.readyState === WebSocket.OPEN && socket.send('ping'), 30_000);
  };
  socket.onmessage = (e) => {
    if (e.data === 'pong') return;
    const msg = JSON.parse(String(e.data)) as LiveMessage;
    if (msg.t === 'state') set({ state: msg.state, connected: true, error: null });
    else set({ error: msg.error });
  };
  socket.onclose = (e) => {
    clearInterval(pingTimer);
    if (ws === socket) ws = null;
    set({ connected: false, state: null });
    if (e.code === 4001) return; // bad credentials: don't hammer the server
    clearTimeout(retryTimer);
    retryTimer = setTimeout(connect, backoff);
    backoff = Math.min(backoff * 2, 20_000);
  };
}

function disconnect() {
  clearTimeout(retryTimer);
  clearInterval(pingTimer);
  ws?.close();
  ws = null;
  set({ connected: false, state: null });
}

export function startLive() {
  connect();
  const p = platform();
  p.onForegroundChange((fg) => (fg ? connect() : disconnect()));
  p.onOnline(connect);
  subscribeStore(() => {
    const s = getState();
    const nextRole = s.activeId ? s.stats[s.activeId]?.role : undefined;
    const roleChanged = role !== undefined && nextRole !== undefined && nextRole !== role;
    role = nextRole ?? role;
    if (s.activeId !== profileId || roleChanged) {
      disconnect();
      connect();
    }
  });
}

export function liveSend(cmd: LiveCommand) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(cmd));
}

/** True while a live test runs. Re-renders only when that flips, not on every vote. */
export function useLiveActive(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => (snapshot.state?.phase ?? 'idle') !== 'idle',
  );
}

export function useLive(): Snapshot {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => snapshot,
  );
}
