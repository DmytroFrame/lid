import { useEffect, useSyncExternalStore } from 'react';
import { Alert, AppState, PermissionsAndroid, Platform } from 'react-native';
import { getApps } from '@react-native-firebase/app';
import {
  AuthorizationStatus,
  deleteToken,
  getInitialNotification,
  getMessaging,
  getToken,
  hasPermission,
  onMessage,
  onNotificationOpenedApp,
  onTokenRefresh,
  requestPermission,
  setAutoInitEnabled,
  setBackgroundMessageHandler,
  type RemoteMessage,
} from '@react-native-firebase/messaging';
import { platform } from '@lid/core/platform';
import { activeProfile, getState, useStore, type Profile, type PushPrefs } from '@lid/core/store';
import { mmkv } from '../platform';

/**
 * Native push (FCM; iOS through APNs): reminders, streak alerts and "live test started" — the counterpart of
 * apps/web/src/lib/push.ts. The server sends notification messages, so the OS shows them while the app is in
 * the background; Android channels `reminders` and `live` are created in MainApplication.kt.
 *
 * Firebase is only configured when google-services.json / GoogleService-Info.plist were present at build time;
 * without them pushAvailable() is false and the UI says notifications are coming soon.
 */

/** Set after the user turned notifications on; the token last sent to the server. */
const ON_KEY = 'push.on';
const TOKEN_KEY = 'push.token';

let available: boolean | undefined;
export function pushAvailable(): boolean {
  if (available === undefined) {
    try {
      available = getApps().length > 0;
    } catch {
      available = false;
    }
  }
  return available;
}

const messaging = () => getMessaging();
const POST_NOTIFICATIONS = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
const runtimePermission = () => Platform.OS === 'android' && Number(Platform.Version) >= 33;
const granted = (s: number) => s === AuthorizationStatus.AUTHORIZED || s === AuthorizationStatus.PROVISIONAL;

async function permitted(): Promise<boolean> {
  if (Platform.OS === 'android') return !runtimePermission() || PermissionsAndroid.check(POST_NOTIFICATIONS);
  return granted(await hasPermission(messaging()));
}

async function askPermission(): Promise<boolean> {
  if (Platform.OS === 'android') {
    return !runtimePermission() || (await PermissionsAndroid.request(POST_NOTIFICATIONS)) === 'granted';
  }
  return granted(await requestPermission(messaging()));
}

/** Whether the OS blocks notifications for this app (after a refused prompt). */
export async function pushBlocked(): Promise<boolean> {
  return pushAvailable() && !(await permitted().catch(() => true));
}

async function call(path: string, method: string, profile: Profile, body: unknown) {
  const res = await fetch(`${platform().apiBase}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${profile.id}.${profile.secret}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`push ${res.status}`);
}

/** Sends the token and this device's preferences to the server (also moves it to the active account). */
async function save(token: string, profile: Profile, prefs: PushPrefs) {
  await call('/push/native', 'PUT', profile, {
    token,
    platform: Platform.OS === 'ios' ? 'ios' : 'android',
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    lang: getState().settings.uiLang,
    ...prefs,
  });
  mmkv.set(TOKEN_KEY, token);
}

// Whether this device receives notifications; `null` while the permission is being checked.
let subscribed: boolean | null = null;
const listeners = new Set<() => void>();
function setSubscribed(next: boolean) {
  if (next === subscribed) return;
  subscribed = next;
  listeners.forEach((l) => l());
}
/** Turned on here and still allowed by the OS (users can revoke it in the system settings). */
async function recheck() {
  if (!pushAvailable() || !mmkv.getBoolean(ON_KEY)) return setSubscribed(false);
  setSubscribed(await permitted().catch(() => false));
}

/** Must run from a tap so the permission prompt has context. Resolves to whether push is now on. */
export async function enablePush(): Promise<boolean> {
  const profile = activeProfile(getState());
  if (!profile || !pushAvailable()) return false;
  if (!(await askPermission())) return false;
  const m = messaging();
  // Auto-init is off in firebase.json: no FCM token (and no Firebase installation) before the user opts in.
  await setAutoInitEnabled(m, true);
  await save(await getToken(m), profile, getState().settings.push);
  mmkv.set(ON_KEY, true);
  setSubscribed(true);
  return true;
}

export async function disablePush(): Promise<void> {
  if (!pushAvailable()) return;
  const profile = activeProfile(getState());
  const token = mmkv.getString(TOKEN_KEY);
  mmkv.remove(ON_KEY);
  mmkv.remove(TOKEN_KEY);
  setSubscribed(false);
  if (profile && token) await call('/push/native', 'DELETE', profile, { token }).catch(() => {});
  const m = messaging();
  await deleteToken(m).catch(() => {});
  await setAutoInitEnabled(m, false).catch(() => {});
}

export async function sendTestPush(): Promise<void> {
  const profile = activeProfile(getState());
  const token = mmkv.getString(TOKEN_KEY);
  if (!pushAvailable() || !profile || !token) throw new Error('push unavailable');
  await call('/push/test', 'POST', profile, { token });
}

/** Whether this device receives notifications; re-renders after enable/disable. */
export function usePushSubscribed(): boolean | null {
  return useSyncExternalStore(subscribe, getSubscribed);
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
const getSubscribed = () => subscribed;

/** The in-app path a notification points to (the server sends `data: { url, tag }`). */
function messageUrl(msg: RemoteMessage | null): string | null {
  const url = msg?.data?.url;
  return typeof url === 'string' && url.startsWith('/') ? url : msg ? '/' : null;
}

/** Path of the notification that launched the app from a cold start, if any. */
export async function initialPushUrl(): Promise<string | null> {
  if (!pushAvailable()) return null;
  return messageUrl(await getInitialNotification(messaging()).catch(() => null));
}

/** Calls back with the path of a notification tapped while the app was in the background. */
export function onPushOpened(cb: (url: string) => void): () => void {
  if (!pushAvailable()) return () => {};
  return onNotificationOpenedApp(messaging(), (msg) => cb(messageUrl(msg) ?? '/'));
}

if (pushAvailable()) {
  recheck();
  // Notification messages are shown by the OS; nothing to do in the background (silences RNFB's warning).
  setBackgroundMessageHandler(messaging(), async () => {});
} else {
  subscribed = false;
}

/**
 * Keeps the server copy current: after switching accounts, changing preferences or the interface language,
 * once per app start and whenever FCM rotates the token (port of the web's usePushSync).
 */
export function usePushSync() {
  const profileId = useStore((s) => s.activeId);
  const prefs = useStore((s) => s.settings.push);
  const lang = useStore((s) => s.settings.uiLang);
  useEffect(() => {
    if (!pushAvailable()) return;
    const timer = setTimeout(async () => {
      const profile = activeProfile(getState());
      if (!profile || !mmkv.getBoolean(ON_KEY)) return;
      const token = await getToken(messaging()).catch(() => null);
      if (token) await save(token, profile, prefs).catch(() => {});
    }, 800);
    return () => clearTimeout(timer);
  }, [profileId, prefs, lang]);

  useEffect(() => {
    if (!pushAvailable()) return;
    const m = messaging();
    const offRefresh = onTokenRefresh(m, (token) => {
      const profile = activeProfile(getState());
      if (profile && mmkv.getBoolean(ON_KEY)) void save(token, profile, getState().settings.push).catch(() => {});
    });
    // Android doesn't show notification messages while the app is open (iOS does, see firebase.json). Only the
    // test needs an answer then: reminders are moot in the open app and the live overlay appears by itself.
    const offMessage = onMessage(m, (msg) => {
      if (Platform.OS === 'android' && msg.data?.tag === 'test' && msg.notification) {
        Alert.alert(msg.notification.title ?? '', msg.notification.body ?? '');
      }
    });
    // The permission may have been changed in the system settings meanwhile.
    const offState = AppState.addEventListener('change', (s) => s === 'active' && void recheck());
    return () => {
      offRefresh();
      offMessage();
      offState.remove();
    };
  }, []);
}
