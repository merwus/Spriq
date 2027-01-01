import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'sql-wasm.wasm'],
      manifest: {
        name: 'Spriq — Интеллектуальные спринты',
        short_name: 'Spriq',
        description:
          'Платформа интеллектуальных спринтов, микрообучения и подготовки к защите проектов.',
        lang: 'ru',
        theme_color: '#075b59',
        background_color: '#f7f8f4',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,wasm,woff2}'],
        // The real TypeScript compiler is large and only needed for TS execution.
        // Do not download it with the app shell; cache its hashed URL on first use.
        // Pyodide mirror is up to 13.2 MiB. The runner lazily caches verified bytes
        // on first Python execution; never precache these files with the shell.
        // The authored exam banks are sizable but optional. Load on the first
        // exam visit rather than with the overview; keep immutable assets offline thereafter.
        globIgnores: ['**/html2canvas-*.js', '**/tsCompiler.worker-*.js', '**/runtime/pyodide/**', '**/exam-full-*.js', '**/interview-bank-*.js', '**/interview-roadmaps-*.js'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        runtimeCaching: [
          {
            // Rasterization is needed only when a learner explicitly captures a web UI.
            urlPattern: /\/assets\/html2canvas-[^/]+\.js$/i,
            handler: 'CacheFirst',
            options: { cacheName: 'spriq-portfolio-renderer-v1', expiration: { maxEntries: 2, maxAgeSeconds: 7776000 } },
          },
          {
            urlPattern: /\/assets\/tsCompiler\.worker-[^/]+\.js$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'spriq-ts-compiler-v1',
              expiration: { maxEntries: 3, maxAgeSeconds: 60 * 60 * 24 * 90 },
            },
          },
          {
            urlPattern: /\/assets\/exam-full-(?:math|science|humanities|russian|english)-[^/]+\.js$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'spriq-exam-mocks-2027-v1',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 90 },
            },
          },
          {
            // Interview banks and roadmap metadata are optional, immutable by
            // hashed URL, and only downloaded when visiting that tool.
            urlPattern: /\/assets\/interview-(?:bank-[a-z]+|roadmaps)-[^/]+\.js$/i,
            handler: 'CacheFirst',
            options: { cacheName: 'spriq-interview-banks-v1', expiration: { maxEntries: 12, maxAgeSeconds: 7776000 } },
          },
          {
            urlPattern: /\/data\/vocab\/.*\.json$/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'spriq-vocab-v2',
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
        manualChunks(rawId) {
          const id=rawId.replaceAll(String.fromCharCode(92),'/');
          // Course-specific data is cacheable independently from the interactive
          // shell, and each dynamic pack import can request just its own data.
          if (/src\/data\/(english[^/]*\.ts|languages\/englishExtraContent\.ts)$/.test(id)) return 'english-curriculum';
          // Four world packs are imported dynamically by OtherLanguageRoute.
          // Let Rolldown split those entry graphs naturally: forcing a pack group
          // can capture shared metadata recursively and fetch German data eagerly.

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
          const examBank=id.match(/src\/data\/examFull(Math|Science|Humanities|Russian|English)\.ts$/);
          if(examBank)return 'exam-full-'+examBank[1].toLowerCase();
          if (/src\/data\/interview(?:IndustryExpansion|Catalog|Transfer)\.ts$/.test(id)) return 'interview-bank-industry';
          if (/src\/data\/(?:interviewSpecializations(?:Dynamic|Native)|interviewWorkspaceQuestions)\.ts$/.test(id)||id.includes('/src/data/interviewDynamic/')) return 'interview-bank-languages';
          if (/src\/data\/interview(?:IndustryRoadmaps|NativeRoadmaps|DynamicRoadmaps|CourseIndex)\.ts$/.test(id)) return 'interview-roadmaps';
          // Let exam metadata follow the lazy page. Forcing it into one
          // manual chunk would recursively capture all five exam banks.
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    // Backend is a separate API process; model extraction and database/runtime
    // writes must not enter the frontend watcher. Static mirror files are read
    // on demand, not HMR modules. Ignore directories themselves to avoid walks.
    watch: { ignored: [/(^|[\\/])backend([\\/]|$)/, /(^|[\\/])public[\\/]runtime[\\/]pyodide([\\/]|$)/] },
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
});
