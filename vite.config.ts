import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'sql-wasm.wasm'],
      manifest: {
        name: 'Spriq — Интеллектуальные спринты',
        short_name: 'Spriq',
        description:
          'Платформа интеллектуальных спринтов, микрообучения и подготовки к защите проектов.',
        lang: 'ru',
        theme_color: '#0F766E',
        background_color: '#F6F6F4',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,wasm}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: /\/data\/vocab\/.*\.json$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'spriq-vocab-cache',
              expiration: {
                maxEntries: 16,
                maxAgeSeconds: 60 * 60 * 24 * 90,
              },
            },
          },
        ],
      },
    }),
  ],
  build: {
    chunkSizeWarningLimit: 550,
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/@codemirror/lang-')) return undefined;
          if (id.includes('node_modules/@codemirror') || id.includes('node_modules/@lezer/common')) {
            return 'codemirror-core';
          }
          if (id.includes('node_modules/chess.js')) return 'chess';
          if (id.includes('node_modules/sql.js')) return 'sqljs';
          if (id.includes('node_modules/lucide-react')) return 'icons';
          if (id.includes('src/data/mastery/') || id.includes('src/data/programmingCurriculum')) {
            return 'curriculum-core';
          }
          if (id.includes('src/data/langAddonsCatalog') || id.includes('src/data/petProjectsCatalog')) {
            return 'curriculum-addons';
          }
          if (id.includes('src/data/cs/')) return 'cs-handbook';
          if (id.includes('src/data/egeCatalog') || id.includes('src/data/examCatalog')) {
            return 'exam-catalog';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
});
