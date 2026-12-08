import pkg from '../../../package.json';

/** App version for Profile and About (the web also shows commit and build time, which native builds don't inject). */
export function versionLabel(): string {
  return pkg.version;
}
