import { useEffect } from 'react';
import { RTL_LANGS, type Lang } from '@lid/shared/constants';
import { useStore } from '@/lib/store';
import { STRINGS, type Strings } from '@/i18n/strings';

export function useT(): Strings {
  return STRINGS[useStore((s) => s.settings.uiLang)];
}

export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
}

export function useDocumentLang() {
  const lang = useStore((s) => s.settings.uiLang);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = RTL_LANGS.includes(lang) ? 'rtl' : 'ltr';
  }, [lang]);
}

export const isRtl = (lang: Lang) => RTL_LANGS.includes(lang);
