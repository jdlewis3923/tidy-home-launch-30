import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { VitePWA } from "vite-plugin-pwa";
import { visualizer } from 'rollup-plugin-visualizer';
import { gzipSync } from 'node:zlib';
import { adFirstHeadTags, AD_FIRST_ENABLED } from "./src/lib/adFirstScreen";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [
    react(),
    visualizer({ filename: 'bundle-report.html', emitFile: true, gzipSize: true, brotliSize: true }),
    {
      name: 'tidy-bundle-budget',
      generateBundle(_options, bundle) {
        const chunks = Object.values(bundle).filter(item => item.type === 'chunk').map(chunk => ({
          file: chunk.fileName, entry: chunk.isEntry, imports: chunk.imports,
          dynamicImports: chunk.dynamicImports, gzipBytes: gzipSync(chunk.code).byteLength,
        }));
        this.emitFile({ type: 'asset', fileName: 'bundle-budget.json', source: JSON.stringify(chunks) });
      },
    } satisfies Plugin,
    // Ad visitors' first /founding screen is written into index.html (dev and build) from the one module the page renders from.
    { name: 'tidy-ad-first-screen', transformIndexHtml: { order: 'pre', handler: (html: string) => html.replace('<!--tidy-ad-first-->', AD_FIRST_ENABLED ? adFirstHeadTags() : '') } } satisfies Plugin,
    mode === "development" && componentTagger(),
    // Spanish visitors (most paid traffic) wait on the Spanish text before the page renders: fetch it alongside
    // the app script instead of after it. Measured in the Dec 22 lab run; preloading every founding chunk was slower.
    {
      name: 'tidy-es-text-preload',
      apply: 'build',
      enforce: 'post',
      transformIndexHtml: {
        order: 'post',
        handler(html: string, ctx) {
          const es = Object.values(ctx.bundle ?? {}).find((c) => c.type === 'chunk' && /translations-es\.ts$/.test(c.facadeModuleId ?? ''));
          if (!es) return html;
          const tag = `<script>(function(){try{var q=new URLSearchParams(location.search).get('lang'),l=q==='es'||q==='en'?q:localStorage.getItem('tidy.lang');if(l!=='es'&&l!=='en')l=/^es/i.test(navigator.language||'')?'es':'en';if(l==='es'){var k=document.createElement('link');k.rel='modulepreload';k.crossOrigin='';k.href='/${es.fileName}';document.head.appendChild(k)}}catch(e){}})()</script>`;
          return html.replace('</head>', tag + '</head>');
        },
      },
    } satisfies Plugin,
    // Main stylesheet must not block first paint: index.html carries the critical
    // hero CSS inline, and src/main.tsx waits for this sheet before React renders.
    {
      name: 'tidy-async-main-css',
      apply: 'build',
      enforce: 'post',
      transformIndexHtml: {
        order: 'post',
        handler(html: string) {
          return html.replace(/<link rel="stylesheet"([^>]*?)href="(\/assets\/index-[^"]+\.css)"([^>]*)>/,
            (_m, a, href, b) => `<link rel="stylesheet" data-tidy-main-css${a}href="${href}"${b} media="print" onload="this.media='all'"><noscript><link rel="stylesheet" href="${href}"></noscript>`);
        },
      },
    } satisfies Plugin,
    // Offline app shell for the Pro Portal only. A root-scoped worker made
    // Android treat the customer dashboard as the already-installed Pro app.
    // Registration is restricted to /pro/ in src/lib/register-sw.ts.
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: null,
      filename: "pro-sw.js",
      devOptions: { enabled: false },
      manifest: false,
      workbox: {
        importScripts: ["push-sw.js"],
        // Precache only the app shell. Photos and hero art are big; caching
        // them up front made first load crawl, so they are cached lazily.
        globPatterns: ["**/*.{js,css,html,ico,svg,woff2}"],
        globIgnores: ["**/*-mobile-*", "**/Admin*.js", "**/node_modules/**"],
        maximumFileSizeToCacheInBytes: 2 * 1024 * 1024,
        navigateFallbackDenylist: [/^\/~oauth/],
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.mode === "navigate",
            handler: "NetworkFirst",
            options: { cacheName: "tidy-pro-pages", networkTimeoutSeconds: 1 },
          },
          {
            urlPattern: ({ url, request }) =>
              url.origin === (globalThis as unknown as { location: { origin: string } }).location.origin &&
              ["style", "script", "font"].includes(request.destination),
            handler: "StaleWhileRevalidate",
            options: { cacheName: "tidy-pro-assets", expiration: { maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 30 } },
          },
          {
            urlPattern: ({ url, request }) =>
              url.origin === (globalThis as unknown as { location: { origin: string } }).location.origin &&
              request.destination === "image",
            handler: "StaleWhileRevalidate",
            options: { cacheName: "tidy-pro-images", expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 7 } },
          },
        ],
      },
    }),
    // Home installation is manifest-only. public/home-sw.js replaces the old
    // cached dashboard worker for one release, then unregisters itself.
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime"],
  },
}));
