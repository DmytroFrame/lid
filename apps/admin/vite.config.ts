import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { buildInfo } from '../../scripts/build-info.mjs';

// Separate site (Pages project "lid-dframe-admin"); nothing here ends up in the learner app's bundle.
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  define: buildInfo(new URL('./package.json', import.meta.url)),
  plugins: [react()],
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2022' },
  server: { port: 5174, proxy: { '/api': 'http://localhost:8789' } },
});
