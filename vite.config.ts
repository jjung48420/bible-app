import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { rmSync, existsSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { APP_DESCRIPTION, APP_NAME, APP_SHORT_NAME } from './src/config.ts';

/**
 * PUBLIC_BUILD=1 (set by the GitHub Pages workflow) strips personal-use
 * translations from dist/ even if they exist locally, so NKJV can never be deployed.
 */
const PRIVATE_PATHS = ['data/bible/nkjv', 'data/bible/private.json'];
function stripPrivateData(): Plugin {
  return {
    name: 'strip-private-data',
    apply: 'build',
    closeBundle() {
      if (process.env.PUBLIC_BUILD !== '1') return;
      for (const p of PRIVATE_PATHS) {
        const abs = path.resolve('dist', p);
        if (existsSync(abs)) rmSync(abs, { recursive: true, force: true });
      }
      console.log('PUBLIC_BUILD: personal-use translations removed from dist/');
    },
  };
}

/**
 * base './' keeps every asset path relative, so the same build works at
 * https://USER.github.io/REPO/ (any repo name), at the domain root, and locally.
 * Routing uses the URL hash, so GitHub Pages never needs a 404 fallback.
 */
export default defineConfig({
  base: './',
  plugins: [
    stripPrivateData(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        name: APP_NAME,
        short_name: APP_SHORT_NAME,
        description: APP_DESCRIPTION,
        lang: 'ko',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f5f0e6',
        theme_color: '#f5f0e6',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // App shell is precached; content is cached at runtime (see src/data/api.ts for ?v= versioning).
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        globIgnores: ['data/**'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // manifest + index decide the content version: prefer network, fall back to cache offline
            urlPattern: ({ url }) => /\/data\/(manifest|index|canon)\.json$/.test(url.pathname),
            handler: 'NetworkFirst',
            options: { cacheName: 'bs-meta', networkTimeoutSeconds: 4, expiration: { maxEntries: 20 } },
          },
          {
            // every other data file is requested with ?v=<contentVersion> → immutable per URL
            urlPattern: ({ url }) => url.pathname.includes('/data/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'bs-data',
              expiration: { maxEntries: 8000, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ request }) => request.destination === 'font',
            handler: 'CacheFirst',
            options: { cacheName: 'bs-fonts', expiration: { maxEntries: 400 }, cacheableResponse: { statuses: [0, 200] } },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/setup.ts'],
  },
});
