export const VERSION = __APP_VERSION__;
export const COMMIT = __APP_COMMIT__;
export const BUILT_AT = __BUILD_TIME__;

/** "1.2.0 (a1b2c3d) · 3 Dec 2026, 18:40" — the build time in the viewer's own timezone and language. */
export function versionLabel(locale: string, builtWord: string) {
  const when = new Date(BUILT_AT).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
  return `${VERSION} (${COMMIT}) · ${builtWord} ${when}`;
}
