// Version stamp baked into the web app and the admin panel at build time.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const git = (cmd) => {
  try {
    return execSync(`git ${cmd}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return '';
  }
};

/** Vite `define` entries: package version, short commit (+ "-dirty" for uncommitted changes) and build time. */
export function buildInfo(packageJsonUrl) {
  const { version } = JSON.parse(readFileSync(packageJsonUrl, 'utf8'));
  const commit = git('rev-parse --short HEAD') || 'dev';
  const dirty = git('status --porcelain') ? '-dirty' : '';
  return {
    __APP_VERSION__: JSON.stringify(version),
    __APP_COMMIT__: JSON.stringify(commit + dirty),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  };
}
