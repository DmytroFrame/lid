import { useEffect, useState } from 'react';
import { activeProfile, getState, useStore, type Profile, type PushPrefs } from '@lid/core/store';

/**
 * Web Push: reminders, streak alerts and "live test started". The subscription belongs to the browser,
 * the preferences live in settings; both are sent to the server, which schedules by the device's time zone.
 */
export type PushSupport = 'ok' | 'install' | 'denied' | 'unsupported';

const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function pushSupport(): PushSupport {
  // iOS offers Web Push only to web apps added to the Home Screen.
  if (isIos() && !standalone()) return 'install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return 'ok';
}

async function registration() {
  return navigator.serviceWorker.ready;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== 'ok') return null;
  // getRegistration, not .ready: without a service worker (dev server) this answers "no" instead of hanging.
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

async function call(path: string, method: string, profile: Profile, body: unknown) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${profile.id}.${profile.secret}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`push ${res.status}`);
}

/** Sends the subscription and this device's preferences to the server (also moves it to the active account). */
async function save(sub: PushSubscription, profile: Profile, prefs: PushPrefs) {
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  await call('/push', 'PUT', profile, {
    endpoint: json.endpoint,
    keys: json.keys,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    lang: getState().settings.uiLang,
    ...prefs,
  });
}

/** Must run from a tap: browsers (iOS especially) only show the permission prompt for a user gesture. */
export async function enablePush(): Promise<boolean> {
  const profile = activeProfile(getState());
  if (!profile || pushSupport() !== 'ok') return false;
  if ((await Notification.requestPermission()) !== 'granted') return false;
  const { key } = (await (await fetch('/api/push/key')).json()) as { key: string };
  const reg = await registration();
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
  await save(sub, profile, getState().settings.push);
  notify();
  return true;
}

export async function disablePush() {
  const profile = activeProfile(getState());
  const sub = await currentSubscription();
  if (!sub) return;
  if (profile) await call('/push', 'DELETE', profile, { endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe();
  notify();
}

export async function sendTestPush() {
  const profile = activeProfile(getState());
  const sub = await currentSubscription();
  if (!profile || !sub) return;
  await call('/push/test', 'POST', profile, { endpoint: sub.endpoint });
}

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** Whether this browser is subscribed; re-checked after enable/disable. */
export function usePushSubscribed(): boolean | null {
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  useEffect(() => {
    const check = () => void currentSubscription().then((s) => setSubscribed(!!s), () => setSubscribed(false));
    check();
    listeners.add(check);
    return () => void listeners.delete(check);
  }, []);
  return subscribed;
}

/**
 * Keeps the server copy current: after switching accounts, changing preferences or the interface language,
 * and once per app start (time zone changes, rotated endpoints).
 */
export function usePushSync() {
  const profileId = useStore((s) => s.activeId);
  const prefs = useStore((s) => s.settings.push);
  const lang = useStore((s) => s.settings.uiLang);
  useEffect(() => {
    const timer = setTimeout(async () => {
      const profile = activeProfile(getState());
      const sub = await currentSubscription().catch(() => null);
      if (profile && sub) await save(sub, profile, prefs).catch(() => {});
    }, 800);
    return () => clearTimeout(timer);
  }, [profileId, prefs, lang]);
}
