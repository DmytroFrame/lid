import { StyleSheet } from 'react-native';
import { RTL_LANGS } from '@lid/shared/constants';
import { useStore } from '@lid/core/store';

/**
 * Writing direction of the UI language. The web sets dir="rtl" on the document for Arabic; React Native's
 * I18nManager is not toggled (it needs a restart), so screens flip rows and align text themselves.
 */
const rtlStyles = StyleSheet.create({
  row: { flexDirection: 'row-reverse' },
  text: { textAlign: 'right', writingDirection: 'rtl' },
});
const ltrStyles = StyleSheet.create({
  row: { flexDirection: 'row' },
  text: {},
});

const RTL = { rtl: true, row: rtlStyles.row, text: rtlStyles.text } as const;
const LTR = { rtl: false, row: ltrStyles.row, text: ltrStyles.text } as const;

export type Dir = typeof RTL | typeof LTR;

export function useDir(): Dir {
  return useStore((s) => RTL_LANGS.includes(s.settings.uiLang)) ? RTL : LTR;
}
