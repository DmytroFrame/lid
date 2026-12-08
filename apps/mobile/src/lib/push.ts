import { useSyncExternalStore } from 'react';

/**
 * Native push: reminders, streak alerts and "live test started" — the counterpart of apps/web/src/lib/push.ts.
 *
 * Not wired yet: the Firebase keys (GoogleService-Info.plist, google-services.json) come later. Until then
 * `PUSH_AVAILABLE` is false, the home prompt is hidden and the profile screen explains that notifications follow.
 *
 * TODO(push): add @react-native-firebase/app + /messaging, then:
 *  - enablePush(): request permission (iOS: messaging().requestPermission(), Android 13+: POST_NOTIFICATIONS),
 *    get the FCM/APNs token and register it with
 *      PUT /api/push/native { token, platform: 'ios' | 'android', tz, lang, remindAt, streakAlerts, liveAlerts }
 *    (Authorization: Bearer <id>.<secret> of the active profile; tz from Intl, lang = settings.uiLang,
 *    the rest from settings.push), then setSubscribed(true).
 *  - disablePush(): DELETE /api/push/native { token }, messaging().deleteToken(), setSubscribed(false).
 *  - sendTestPush(): POST /api/push/test { token }.
 *  - keep the server copy current after switching profiles, changing settings.push or the UI language and on
 *    token refresh (messaging().onTokenRefresh), like usePushSync() on the web.
 */
export const PUSH_AVAILABLE = false;

export function pushAvailable(): boolean {
  return PUSH_AVAILABLE;
}

// Whether this device is registered; `null` while unknown (the web checks its subscription asynchronously).
let subscribed: boolean | null = false;
const listeners = new Set<() => void>();
function setSubscribed(next: boolean) {
  subscribed = next;
  listeners.forEach((l) => l());
}

/** Must run from a tap so the permission prompt has context. Resolves to whether push is now on. */
export async function enablePush(): Promise<boolean> {
  if (!PUSH_AVAILABLE) return false;
  setSubscribed(true);
  return true;
}

export async function disablePush(): Promise<void> {
  if (!PUSH_AVAILABLE) return;
  setSubscribed(false);
}

export async function sendTestPush(): Promise<void> {
  if (!PUSH_AVAILABLE) throw new Error('push unavailable');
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
