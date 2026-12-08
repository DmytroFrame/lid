import { getState } from '@lid/core/store';

export type Haptic = 'tap' | 'success' | 'error' | 'celebrate';

const PATTERNS: Record<Haptic, number[]> = {
  tap: [8],
  success: [18],
  error: [40, 60, 40],
  celebrate: [20, 50, 20, 50, 60],
};

/**
 * iOS Safari has no Vibration API. Since iOS 18 toggling a native `<input type="checkbox" switch>`
 * plays the system haptic, so a hidden switch is clicked once per pulse.
 */
let iosSwitch: HTMLLabelElement | null = null;
function iosTick() {
  if (!iosSwitch) {
    iosSwitch = document.createElement('label');
    iosSwitch.setAttribute('aria-hidden', 'true');
    iosSwitch.style.cssText = 'position:fixed;left:-9999px;opacity:0;pointer-events:none';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    input.tabIndex = -1;
    iosSwitch.appendChild(input);
    document.body.appendChild(iosSwitch);
  }
  iosSwitch.click();
}

export function haptic(kind: Haptic) {
  if (!getState().settings.vibration) return;
  const pattern = PATTERNS[kind];
  if (typeof navigator.vibrate === 'function') {
    navigator.vibrate(pattern);
    return;
  }
  // One tick per vibration segment (every other entry is a pause).
  const pulses = Math.ceil(pattern.length / 2);
  for (let i = 0; i < pulses; i++) setTimeout(iosTick, i * 90);
}
