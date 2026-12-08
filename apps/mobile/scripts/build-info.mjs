// Version stamp for the About screen, written into src/buildInfo.ts right before a release bundle is built
// (Gradle task writeBuildInfo, Xcode phase "Bundle React Native code and images") and reset afterwards, so the
// committed file always holds the development default.
//   node scripts/build-info.mjs --version 1.0 --build 1   write version, build number, commit and build time
//   node scripts/build-info.mjs --reset                   restore the default
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root, 'src', 'buildInfo.ts');

const git = (cmd) => {
  try {
    return execSync(`git ${cmd}`, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return '';
  }
};

const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : null;
};

let info = { version: null, build: null, commit: 'dev', builtAt: null };
if (!args.includes('--reset')) {
  // Ignore our own file: it is about to change and would always mark the build dirty.
  const dirty = git('status --porcelain -- . ../../packages ":(exclude)src/buildInfo.ts"') ? '-dirty' : '';
  info = {
    version: arg('version'),
    build: arg('build'),
    commit: (git('rev-parse --short HEAD') || 'dev') + dirty,
    builtAt: new Date().toISOString(),
  };
}

const q = (v) => (v === null ? 'null' : `'${String(v).replace(/[\\']/g, '\\$&')}'`);
writeFileSync(
  target,
  `// Written by scripts/build-info.mjs for release builds; the committed copy is the development default.
export const BUILD_INFO: { version: string | null; build: string | null; commit: string; builtAt: string | null } = {
  version: ${q(info.version)},
  build: ${q(info.build)},
  commit: ${q(info.commit)},
  builtAt: ${q(info.builtAt)},
};
`,
);
console.log(`build-info: ${info.version ?? '-'} (${info.build ?? '-'}) ${info.commit} ${info.builtAt ?? ''}`);
