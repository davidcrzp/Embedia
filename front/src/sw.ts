/// <reference lib="webworker" />
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { clientsClaim, skipWaiting } from 'workbox-core';
import { registerRoute, setCatchHandler } from 'workbox-routing';
import {
  CacheFirst,
  NetworkFirst,
  NetworkOnly,
  StaleWhileRevalidate,
} from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
// Añadimos el plugin para gestionar respuestas opacas
import { CacheableResponsePlugin } from 'workbox-cacheable-response';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

// ─────────────────────────────────────────────────────────────
// Ciclo install → activate
// ─────────────────────────────────────────────────────────────
self.skipWaiting();
clientsClaim();

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// ─────────────────────────────────────────────────────────────
// 1. Navegación (HTML) → NetworkFirst
// ─────────────────────────────────────────────────────────────
const pagesStrategy = new NetworkFirst({
  cacheName: 'pages',
  networkTimeoutSeconds: 3,
  plugins: [
    new ExpirationPlugin({ maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 7 }),
  ],
});

registerRoute(
  ({ request }) => request.mode === 'navigate',
  pagesStrategy
);

setCatchHandler(async ({ event }) => {
  if (event.request.mode === 'navigate') {
    const offlinePage = await caches.match('/offline');
    if (offlinePage) return offlinePage;
  }
  return Response.error();
});

// ─────────────────────────────────────────────────────────────
// 2. GraphQL (POST) → NetworkFirst con hash por body
// ─────────────────────────────────────────────────────────────
const graphqlStrategy = new NetworkFirst({
  cacheName: 'graphql',
  networkTimeoutSeconds: 3,
  plugins: [
    new ExpirationPlugin({ maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 }),
    {
      async cacheKeyWillBeUsed({ request }) {
        if (request.method !== 'POST') return request;
        const cloned = request.clone();
        const body = await cloned.text();
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
        const hex = Array.from(new Uint8Array(buf))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
        const url = new URL(request.url);
        url.searchParams.set('sw-hash', hex);
        return url.toString();
      },
      async cacheWillUpdate({ request, response }) {
        if (!response || response.status !== 200) return null;
        if (request.method === 'POST') {
          const body = await request.clone().text();
          if (/"query"\s*:\s*"\s*mutation/.test(body)) return null;
        }
        return response;
      },
    },
  ],
});

registerRoute(
  ({ url, request }) => url.pathname === '/graphql' && request.method === 'POST',
  graphqlStrategy
);

// ─────────────────────────────────────────────────────────────
// 3. Imágenes de producto → CacheFirst (CON SOPORTE PARA OPAQUE)
//    Se añade CacheableResponsePlugin para aceptar status 0 y 200.
// ─────────────────────────────────────────────────────────────
registerRoute(
  ({ url }) => /\/uploads\/.*\.(png|jpg|jpeg|webp|svg|gif)$/i.test(url.pathname),
  new CacheFirst({
    cacheName: 'product-images',
    plugins: [
      // ESTE ES EL CAMBIO CLAVE: Permite cachear respuestas opacas (status 0)
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({ maxEntries: 600, maxAgeSeconds: 60 * 60 * 24 * 30 }),
    ],
  })
);

// ─────────────────────────────────────────────────────────────
// 4. Google Fonts → CacheFirst
// ─────────────────────────────────────────────────────────────
registerRoute(
  ({ url }) => /^https:\/\/fonts\.(googleapis|gstatic)\.com\//i.test(url.href),
  new CacheFirst({
    cacheName: 'google-fonts',
    plugins: [
      new ExpirationPlugin({ maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 }),
    ],
  })
);

// ─────────────────────────────────────────────────────────────
// 5. Tiles de OpenStreetMap → StaleWhileRevalidate
// ─────────────────────────────────────────────────────────────
registerRoute(
  ({ url }) => /^https:\/\/[a-c]\.tile\.openstreetmap\.org\//i.test(url.href),
  new StaleWhileRevalidate({
    cacheName: 'osm-tiles',
    plugins: [
      new ExpirationPlugin({ maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 7 }),
    ],
  })
);

// ─────────────────────────────────────────────────────────────
// 6. Nominatim (Geocoding) → NetworkFirst
// ─────────────────────────────────────────────────────────────
registerRoute(
  ({ url }) => /^https:\/\/nominatim\.openstreetmap\.org\//i.test(url.href),
  new NetworkFirst({
    cacheName: 'nominatim',
    networkTimeoutSeconds: 3,
    plugins: [
      new ExpirationPlugin({ maxEntries: 50, maxAgeSeconds: 60 * 60 * 24 }),
    ],
  })
);

// ─────────────────────────────────────────────────────────────
// 7. SDK Mercado Pago → NetworkOnly
// ─────────────────────────────────────────────────────────────
registerRoute(
  ({ url }) => /^https:\/\/sdk\.mercadopago\.com\//i.test(url.href),
  new NetworkOnly()
);
