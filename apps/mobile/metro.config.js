const path = require('path');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

const projectRoot = __dirname;
const repoRoot = path.resolve(projectRoot, '../..');

/**
 * Monorepo setup: npm workspaces hoist everything to the repo root, and @lid/* packages are symlinks
 * that export raw TypeScript via package.json "exports". Bundled data and question images are read
 * straight from apps/web/public, so the whole repo is watched.
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {
  watchFolders: [repoRoot],
  resolver: {
    nodeModulesPaths: [path.join(projectRoot, 'node_modules'), path.join(repoRoot, 'node_modules')],
    unstable_enablePackageExports: true,
    // Watchman hangs on `watch-project` under ~/Documents when macOS has not granted it Files & Folders
    // access; the Node crawler is fast enough here. Opt back in with RN_USE_WATCHMAN=1.
    useWatchman: process.env.RN_USE_WATCHMAN === '1',
    // Never pick up a second copy of a singleton from a nested node_modules.
    extraNodeModules: {
      react: path.join(repoRoot, 'node_modules/react'),
      'react-native': path.join(repoRoot, 'node_modules/react-native'),
    },
    blockList: [
      /\/\.git\//,
      /\/\.wrangler\//,
      /\/apps\/(web|admin)\/dist\//,
      /\/apps\/(web|admin)\/dev-dist\//,
      /\/apps\/mobile\/(ios|android)\/build\//,
      /\/apps\/mobile\/ios\/Pods\//,
      /\/apps\/mobile\/android\/(\.gradle|app\/build|\.cxx)\//,
    ],
  },
};

module.exports = mergeConfig(getDefaultConfig(projectRoot), config);
