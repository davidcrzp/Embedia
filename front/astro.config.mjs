import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';
import tailwind from '@astrojs/tailwind';
import netlify from '@astrojs/netlify';
import node from '@astrojs/node';
import sitemap from '@astrojs/sitemap';
import AstroPWA from '@vite-pwa/astro';

const BACKEND = process.env.BACKEND_URL ?? 'http://localhost:4000';
const SITE = process.env.PUBLIC_SITE_URL ?? 'https://embedia.netlify.app';
const isLocalPreview = process.env.ASTRO_LOCAL_PREVIEW === '1';

export default defineConfig({
  site: SITE,
  output: 'hybrid',
  adapter: isLocalPreview ? node({ mode: 'standalone' }) : netlify(),
  integrations: [
    preact({ compat: true }),
    tailwind({ applyBaseStyles: false }),
    sitemap({ filter: (page) => !page.includes('/login') }),
    AstroPWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      includeAssets: ['favicon.svg', 'og-default.svg'],
      manifest: {
        name: 'Embedia — Componentes y SBC para sistemas embebidos',
        short_name: 'Embedia',
        description: 'Compra microcontroladores, SBC, sensores y herramientas de laboratorio.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#ff6b1a',
        background_color: '#0a0a0a',
        icons: [
          { src: '/icons/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Shell offline
        navigateFallback: '/offline',
        navigateFallbackDenylist: [/^\/admin/, /^\/api/, /^\/auth/, /^\/upload/, /^\/graphql/],
        globPatterns: ['**/*.{css,js,html,svg,png,ico,txt,webp,woff2,json}'],
        cleanupOutdatedCaches: true,

        // Ciclo install → activate con toma de control inmediata
        skipWaiting: true,
        clientsClaim: true,

        runtimeCaching: [
          // 1. Navegación (páginas HTML) → NetworkFirst con fallback a caché/offline
          {
            urlPattern: ({ request }) => request.mode === 'navigate',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'pages',
              networkTimeoutSeconds: 3,
              expiration: { maxEntries: 30, maxAgeSeconds: 86400 },
            },
          },

          // 2. GraphQL queries (POST) → NetworkFirst con clave por hash del body.
          //    Mutations se excluyen para no reejecutar pagos offline.
          {
            urlPattern: /\/graphql$/,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'graphql',
              networkTimeoutSeconds: 3,
              expiration: { maxEntries: 100, maxAgeSeconds: 86400 },
              plugins: [
                {
                  async cacheKeyWillBeUsed({ request }) {
                    if (request.method !== 'POST') return request;
                    const cloned = request.clone();
                    const body = await cloned.text();
                    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
                    const hex = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
                    const url = new URL(request.url);
                    url.searchParams.set('sw-hash', hex);
                    return url.toString();
                  },
                  async cacheWillUpdate({ request, response }) {
                    if (!response || response.status !== 200) return null;
                    if (request.method === 'POST') {
                      const body = await request.clone().text();
                      // Excluir mutations: "query":"mutation ...
                      if (/"query"\s*:\s*"\s*mutation/.test(body)) return null;
                    }
                    return response;
                  },
                },
              ],
            },
          },

          // 3. Imágenes de producto → CacheFirst
          {
            urlPattern: /\/uploads\/.*\.(png|jpg|jpeg|webp|svg|gif)$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'product-images',
              expiration: { maxEntries: 100, maxAgeSeconds: 604800 },
            },
          },

          // 4. Google Fonts → CacheFirst
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts',
              expiration: { maxEntries: 20, maxAgeSeconds: 31536000 },
            },
          },

          // 5. Tiles OpenStreetMap → StaleWhileRevalidate
          {
            urlPattern: /^https:\/\/[a-c]\.tile\.openstreetmap\.org\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'osm-tiles',
              expiration: { maxEntries: 100, maxAgeSeconds: 604800 },
            },
          },

          // 6. Nominatim (geocoding) → NetworkFirst corto
          {
            urlPattern: /^https:\/\/nominatim\.openstreetmap\.org\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'nominatim',
              networkTimeoutSeconds: 3,
              expiration: { maxEntries: 50, maxAgeSeconds: 86400 },
            },
          },

          // 7. SDK de Mercado Pago → siempre red (pago requiere conexión real)
          {
            urlPattern: /^https:\/\/sdk\.mercadopago\.com\/.*/i,
            handler: 'NetworkOnly',
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  server: { port: 5173, host: true },
  compressHTML: true,
  build: { inlineStylesheets: 'auto' },
  prefetch: false,
  vite: {
    server: {
      port: 5173,
      proxy: {
        '/graphql': { target: BACKEND, changeOrigin: false },
        '/auth':    { target: BACKEND, changeOrigin: false },
        '/api':     { target: BACKEND, changeOrigin: false },
        '/upload':  { target: BACKEND, changeOrigin: false },
        '/uploads': { target: BACKEND, changeOrigin: false },
      },
    },
  },
});
