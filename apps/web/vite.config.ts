import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { buildInfo } from '../../scripts/build-info.mjs';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  define: buildInfo(new URL('./package.json', import.meta.url)),
  resolve: {
    alias: { '@/': fileURLToPath(new URL('./src/', import.meta.url)) },
  },
  plugins: [
    react(),
    VitePWA({
      // 'prompt': a new version is applied at a safe moment (see src/lib/pwa.ts), never mid-lesson.
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Leben in Deutschland — Trainer',
        short_name: 'LiD Trainer',
        description: 'Alle 300 + 160 Fragen für den Einbürgerungstest lernen',
        lang: 'de',
        // Same as the light app background; the <meta name="theme-color"> tags switch it for dark mode.
        theme_color: '#ffffff',
        background_color: '#ffffff',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Push notification handlers (public/push-sw.js).
        importScripts: ['push-sw.js'],
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}', 'data/questions.json', 'licenses.txt'],
        navigateFallbackDenylist: [/^\/api\//, /^\/licenses\.txt$/],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/data/tr/'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'translations' },
          },
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/api/translate'),
            handler: 'CacheFirst',
            options: { cacheName: 'ai-translations', expiration: { maxEntries: 2000 } },
          },
        ],
      },
    }),
  ],
  build: {
    target: 'es2022',
    rollupOptions: {
      // React changes rarely; a separate chunk stays cached across app deploys.
      output: {
        manualChunks: (id: string) => (/node_modules\/(react|react-dom|scheduler|wouter)\//.test(id) ? 'react' : undefined),
      },
    },
  },
  server: {
    proxy: { '/api': 'http://localhost:8788' },
  },
});
