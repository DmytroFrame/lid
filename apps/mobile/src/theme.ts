import { useColorScheme } from 'react-native';
import { DarkTheme, DefaultTheme, type Theme as NavTheme } from '@react-navigation/native';
import { darkTheme, lightTheme, type Theme } from '@lid/tokens/theme';

/** Current token theme, following the system appearance. */
export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? darkTheme : lightTheme;
}

export function navigationTheme(t: Theme): NavTheme {
  const base = t.dark ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: t.brand,
      background: t.bg,
      card: t.surface,
      text: t.text,
      border: t.border,
      notification: t.red,
    },
  };
}
