import { BUILD_INFO } from '../../buildInfo';

/** "1.0 (12)": versionName/versionCode (iOS CFBundleShortVersionString/CFBundleVersion); "dev" from Metro. */
function appVersion(): string {
  const { version, build } = BUILD_INFO;
  if (!version) return 'dev';
  return build ? `${version} (${build})` : version;
}

/**
 * Without arguments the short form for Profile; with them like the web's About:
 * "1.0 (12) · a1b2c3d · built 3 Dec 2026, 18:40" — the build time in the viewer's own time zone and language.
 */
export function versionLabel(locale?: string, builtWord?: string): string {
  const short = appVersion();
  if (!locale || !BUILD_INFO.builtAt) return short;
  let when = BUILD_INFO.builtAt;
  try {
    when = new Date(BUILD_INFO.builtAt).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    // Keep the ISO string if the locale is unknown to Intl.
  }
  return `${short} · ${BUILD_INFO.commit} · ${builtWord ?? ''} ${when}`;
}
