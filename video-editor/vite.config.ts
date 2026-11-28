import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false, // wir registrieren selbst (src/pwa.ts)
      includeAssets: ['icons/*.png', 'favicon.svg'],
      manifest: {
        name: 'SeaCut – Offline Video Editor',
        short_name: 'SeaCut',
        description: 'Offline-Video-Editor für TikTok-Storytelling mit Voiceover',
        lang: 'de',
        theme_color: '#0b0f17',
        background_color: '#0b0f17',
        display: 'standalone',
        orientation: 'any',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // App-Shell inkl. ffmpeg.wasm (≈31 MB) und aller Fonts komplett vorab cachen
        globPatterns: ['**/*.{js,css,html,wasm,woff2,woff,png,svg,ico,webmanifest}'],
        maximumFileSizeToCacheInBytes: 64 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        // Keine Runtime-Caching-Regeln: die App macht keine externen Anfragen.
        runtimeCaching: [],
      },
      devOptions: { enabled: false },
    }),
  ],
  base: './',
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
});
