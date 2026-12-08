import { RTL_LANGS, type Lang } from '@lid/shared/constants';
import { useStore } from './store';
import { STRINGS, type Strings } from './i18n/strings';

export { STRINGS, type Strings };

export function useT(): Strings {
  return STRINGS[useStore((s) => s.settings.uiLang)];
}

export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
}

export const isRtl = (lang: Lang) => RTL_LANGS.includes(lang);
