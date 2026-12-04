import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { buildInfo } from '../../scripts/build-info.mjs';

// Separate site (Pages project "lid-dframe-admin"); nothing here ends up in the learner app's bundle.
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  define: buildInfo(new URL('./package.json', import.meta.url)),
  plugins: [
    react(),
    VitePWA({
      // Only the shell is cached; admin data always comes from the network.
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'LiD Trainer — Admin',
        short_name: 'LiD Admin',
        description: 'Адмін-панель LiD Trainer',
        lang: 'uk',
        theme_color: '#1c1c1e',
        background_color: '#f6f6f4',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2022' },
  server: { port: 5174, proxy: { '/api': 'http://localhost:8789' } },
});
