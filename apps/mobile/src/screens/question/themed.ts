import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';
import type { Theme } from '@lid/tokens/theme';
import { useTheme } from '../../theme';

type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

/**
 * Theme-dependent StyleSheets, built once per theme (light/dark) and shared by every row,
 * so hot list items never allocate style objects while rendering.
 */
export function themedStyles<T extends NamedStyles<T>>(make: (t: Theme) => T) {
  const cache = new WeakMap<Theme, T>();
  const get = (t: Theme) => {
    let s = cache.get(t);
    if (!s) cache.set(t, (s = StyleSheet.create(make(t))));
    return s;
  };
  return function useThemedStyles() {
    const t = useTheme();
    return get(t);
  };
}

/** `#rrggbb` with an alpha (0–1), for the web's color-mix(... N%, transparent) tints. */
export function alpha(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}
