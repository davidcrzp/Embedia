/// <reference lib="webworker" />
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { clientsClaim, skipWaiting } from 'workbox-core';
import { registerRoute, NavigationRoute } from 'workbox-routing';
import {
  CacheFirst,
  NetworkFirst,
  NetworkOnly,
  StaleWhileRevalidate,
} from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

// ─────────────────────────────────────────────────────────────
// Ciclo install → activate
// ─────────────────────────────────────────────────────────────
self.skipWaiting();       // toma control sin esperar a que cierren pestañas
clientsClaim();           // reclama clientes abiertos tras activación

// Workbox inyecta aquí la lista de assets del build (HTML, JS, CSS, íconos)
precacheAndRoute(self.__WB_MANIFEST);

// Elimina entradas de cachés de versiones anteriores
cleanupOutdatedCaches();

// ─────────────────────────────────────────────────────────────
// Navegación (HTML) → NetworkFirst con fallback a /offline
// ─────────────────────────────────────────────────────────────
const pagesStrategy = new NetworkFirst({
  cacheName: 'pages',
  networkTimeoutSeconds: 3,
  plugins: [
    new ExpirationPlugin({ maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 }),
  ],
});

const navigationRoute = new NavigationRoute(pagesStrategy, {
  denylist: [
    /^\/admin/,
    /^\/api/,
    /^\/auth/,
    /^\/upload/,
    /^\/graphql/,
    /^\/_astro/,
    /^\/icons/,
    /^\/manifest\.webmanifest$/,
    /^\/sw\.js$/,
  ],
});

// Fallback: si NetworkFirst agota el timeout y no hay caché, sirve /offline
self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return;
  const url = new URL(event.request.url);
  if (navigationRoute.options.denylist.some((r) => r.test(url.pathname))) return;

  event.respondWith(
    pagesStrategy.handle(event).catch(async () => {
      const cached = await caches.match('/offline');
      if (cached) return cached;
      return new Response(
        '<!doctype html><h1>Sin conexión</h1><p>Recarga cuando vuelvas a tener internet.</p>',
        { headers: { 'Content-Type': 'text/html; charset=utf-8' }, status: 200 },
      );
    }),
  );
});

// ─────────────────────────────────────────────────────────────
// GraphQL (POST) → NetworkFirst con clave por hash del body.
// Mutations no se cachean.
// ─────────────────────────────────────────────────────────────
const graphqlStrategy = new NetworkFirst({
  cacheName: 'graphql',
  networkTimeoutSeconds: 3,
  plugins: [
    new ExpirationPlugin({ maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 }),
    {
      async cacheKeyWillBeUsed({ request }: { request: Request }) {
        if (request.method !== 'POST') return request;
        const cloned = request.clone();
        const body = await cloned.text();
        const buf = await crypto.subtle.digest(
          'SHA-256',
          new TextEncoder().encode(body),
        );
        const hex = Array.from(new Uint8Array(buf))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
        const url = new URL(request.url);
        url.searchParams.set('sw-hash', hex);
        return url.toString();
      },
      async cacheWillUpdate({ request, response }: { request: Request; response: Response }) {
        if (!response || response.status !== 200) return null;
        if (request.method === 'POST') {
          const body = await request.clone().text();
          // Excluir mutations para no re-ejecutar acciones offline
          if (/"query"\s*:\s*"\s*mutation/.test(body)) return null;
        }
        return response;
      },
    },
  ],
});

registerRoute(
  ({ url, request }) => url.pathname === '/graphql' && request.method === 'POST',
  graphqlStrategy,
);

// ─────────────────────────────────────────────────────────────
// Imágenes de producto → CacheFirst
// ─────────────────────────────────────────────────────────────
registerRoute(
  ({ url }) => /\/uploads\/.*\.(png|jpg|jpeg|webp|svg|gif)$/i.test(url.pathname),
  new CacheFirst({
    cacheName: 'product-images',
    plugins: [
      new ExpirationPlugin({ maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 7 }),
    ],
  }),
);

// ─────────────────────────────────────────────────────────────
// Google Fonts → CacheFirst
// ─────────────────────────────────────────────────────────────
registerRoute(
  ({ url }) => /^https:\/\/fonts\.(googleapis|gstatic)\.com\//i.test(url.href),
  new CacheFirst({
    cacheName: 'google-fonts',
    plugins: [
      new ExpirationPlugin({ maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 }),
    ],
  }),
);

// ─────────────────────────────────────────────────────────────
// Tiles de OpenStreetMap → StaleWhileRevalidate
// ─────────────────────────────────────────────────────────────
registerRoute(
  ({ url }) => /^https:\/\/[a-c]\.tile\.openstreetmap\.org\//i.test(url.href),
  new StaleWhileRevalidate({
    cacheName: 'osm-tiles',
    plugins: [
      new ExpirationPlugin({ maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 7 }),
    ],
  }),
);

// ─────────────────────────────────────────────────────────────
// Nominatim → NetworkFirst corto
// ─────────────────────────────────────────────────────────────
registerRoute(
  ({ url }) => /^https:\/\/nominatim\.openstreetmap\.org\//i.test(url.href),
  new NetworkFirst({
    cacheName: 'nominatim',
    networkTimeoutSeconds: 3,
    plugins: [
      new ExpirationPlugin({ maxEntries: 50, maxAgeSeconds: 60 * 60 * 24 }),
    ],
  }),
);

// ─────────────────────────────────────────────────────────────
// SDK Mercado Pago → siempre red
// ─────────────────────────────────────────────────────────────
registerRoute(
  ({ url }) => /^https:\/\/sdk\.mercadopago\.com\//i.test(url.href),
  new NetworkOnly(),
);
