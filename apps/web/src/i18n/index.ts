import { useEffect } from 'react';
import { RTL_LANGS } from '@lid/shared/constants';
import { useStore } from '@lid/core/store';

export { fmt, isRtl, useT, type Strings } from '@lid/core/i18n';

export function useDocumentLang() {
  const lang = useStore((s) => s.settings.uiLang);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = RTL_LANGS.includes(lang) ? 'rtl' : 'ltr';
  }, [lang]);
}
