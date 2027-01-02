import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// Capture the real entry's static dependency graph, not chunk-name guesses. Optional
// routes stay available offline after use instead of competing with the first lesson.
const shellAssets = new Set<string>();
const collectShell: Plugin = {
  name: 'spriq-offline-entry', apply: 'build', enforce: 'post',
  generateBundle(_options, bundle) {
    shellAssets.clear();
    const visit = (name: string) => {
      if (shellAssets.has(name)) return;
      shellAssets.add(name);
      const item = bundle[name];
      if (item?.type !== 'chunk') return;
      item.imports.forEach(visit);
      item.viteMetadata?.importedCss.forEach(visit);
      item.viteMetadata?.importedAssets.forEach(visit);
    };
    for (const item of Object.values(bundle)) {
      if (item.type === 'chunk' && item.isEntry && item.facadeModuleId?.endsWith('/index.html')) visit(item.fileName);
    }
  },
};

// Keep warm installations' bounded caches when extending the static policy.
const immutable = (cacheName: string, maxEntries: number) => ({
  handler: 'CacheFirst' as const,
  options: {cacheName, cacheableResponse: {statuses: [200]}, expiration: {maxEntries, maxAgeSeconds: 7776000, purgeOnQuotaError: true}},
});

export default defineConfig({
  plugins: [
    react(),
    collectShell,
    VitePWA({
      // Do not take over a tab in the middle of an exam or unsaved edit. An
      // installed update activates when the previous generation's tabs have closed.
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'],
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
        clientsClaim: true,
        skipWaiting: false,
        // SPRIQ routes use a hash. API documents, media and missing files must
        // never be turned into a successful HTML response by an installed SW.
        navigateFallbackAllowlist: [/^\/(?:index\.html)?(?:\?.*)?$/],
        globPatterns: ['index.html', 'registerSW.js', 'assets/*.{js,css}', 'fonts/*.{css,woff2}'],
        globIgnores: ['**/tsCompiler.worker-*.js'],
        manifestTransforms: [async entries => {
          if (!shellAssets.size) throw new Error('Production app shell was not identified.');
          return {manifest: entries.filter(({url}) => !url.startsWith('assets/') || shellAssets.has(url)), warnings: []};
        }],
        runtimeCaching: [
          {
            urlPattern: ({sameOrigin, url}) => sameOrigin && !url.search &&
              /^\/assets\/exam-full-(?:math|science|humanities|russian|english|german|french|spanish|chinese)-[A-Za-z0-9_-]{8}\.js$/.test(url.pathname),
            ...immutable('spriq-exam-mocks-2027-v1', 18),
          },
          {
            urlPattern: ({sameOrigin, url}) => sameOrigin && !url.search &&
              /^\/assets\/interview-(?:bank-[a-z]+|roadmaps)-[A-Za-z0-9_-]{8}\.js$/.test(url.pathname),
            ...immutable('spriq-interview-banks-v1', 12),
          },
          {
            urlPattern: ({sameOrigin, url}) => sameOrigin && !url.search &&
              /^\/assets\/tsCompiler\.worker-[A-Za-z0-9_-]{8}\.js$/.test(url.pathname),
            ...immutable('spriq-ts-compiler-v1', 3),
          },
          {
            urlPattern: ({sameOrigin, url}) => sameOrigin && !url.search &&
              /^\/assets\/html2canvas-[A-Za-z0-9_-]{8}\.js$/.test(url.pathname),
            ...immutable('spriq-portfolio-renderer-v1', 2),
          },
          {
            // Only immutable public build outputs. Never match /api, query
            // strings, other origins, unversioned scripts or private downloads.
            urlPattern: ({sameOrigin, url}) => sameOrigin && !url.search &&
              /^\/assets\/[A-Za-z0-9._-]+-[A-Za-z0-9_-]{8}\.(?:js|css|wasm)$/.test(url.pathname),
            ...immutable('spriq-built-assets-v1', 160),
          },
          {
            urlPattern: ({sameOrigin, url}) => sameOrigin && !url.search &&
              /^\/data\/vocab\/(en_(?:a[012]|b[12]|c[12]|manifest)|(?:de|es|fr|zh)_vocab)\.json$/.test(url.pathname),
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'spriq-vocab-v2', cacheableResponse: {statuses: [200]},
              expiration: {maxEntries: 16, maxAgeSeconds: 7776000, purgeOnQuotaError: true},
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
        codeSplitting: { groups: [
          {
            name: 'english-curriculum', priority: 10, includeDependenciesRecursively: false,
            // English storage reads shared account keys; grouping those services
            // recursively pulled ~302 kB of lesson data into the overview.
            test: rawId => /src\/data\/(english[^/]*\.ts|languages\/englishExtraContent\.ts)$/.test(rawId.replaceAll('\\','/')),
          },
          { debugName: 'spriq-feature-split', name(rawId) {
            const id=rawId.replaceAll('\\','/');
            // Four world packs are imported dynamically by OtherLanguageRoute.
            // Let Rolldown split those entry graphs naturally: forcing a pack group
            // can capture shared metadata recursively and fetch German data eagerly.

            if (id.includes('node_modules/@codemirror/lang-')) return null;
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
            const examBank=id.match(/src\/data\/examFull(Math|Science|Humanities|Russian|English|German|French|Spanish|Chinese)\.ts$/);
            if(examBank)return 'exam-full-'+examBank[1].toLowerCase();
            if (/src\/data\/interview(?:IndustryExpansion|Catalog|Transfer)\.ts$/.test(id)) return 'interview-bank-industry';
            if (/src\/data\/(?:interviewSpecializations(?:Dynamic|Native)|interviewWorkspaceQuestions)\.ts$/.test(id)||id.includes('/src/data/interviewDynamic/')) return 'interview-bank-languages';
            if (/src\/data\/interview(?:IndustryRoadmaps|NativeRoadmaps|DynamicRoadmaps|CourseIndex)\.ts$/.test(id)) return 'interview-roadmaps';
            // Let exam metadata follow the lazy page. Forcing it into one
            // manual chunk would recursively capture all five exam banks.
            return null;
          } },
        ] },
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
