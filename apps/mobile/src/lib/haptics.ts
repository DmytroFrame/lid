import { trigger, type HapticFeedbackTypes } from 'react-native-haptic-feedback';
import { getState } from '@lid/core/store';

export type Haptic = 'tap' | 'success' | 'error' | 'celebrate';

const TYPES: Record<Haptic, keyof typeof HapticFeedbackTypes> = {
  tap: 'impactLight',
  success: 'notificationSuccess',
  error: 'notificationError',
  celebrate: 'notificationSuccess',
};

/** Same kinds as the web app; respects the vibration setting. */
export function haptic(kind: Haptic) {
  if (!getState().settings.vibration) return;
  trigger(TYPES[kind], { enableVibrateFallback: true, ignoreAndroidSystemSettings: false });
}
