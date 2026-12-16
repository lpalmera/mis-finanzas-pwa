/**
 * sw.js — Service Worker con estrategia Network-First y Respaldo Offline (v1.5)
 * Permite ver cambios de código al instante cuando hay red y funcionar 100% offline sin internet.
 */
'use strict';

// Parámetro ajustable: incrementa esta versión cuando despliegues cambios importantes
const CACHE_NAME = 'mis-finanzas-cache-v1.5';
const CHART_CDN_URL = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js';

const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css?v=1.5',
  './js/db.js?v=1.5',
  './js/finance.js?v=1.5',
  './js/ui.js?v=1.5',
  './js/backup.js?v=1.5',
  './js/app.js?v=1.5',
  './assets/logo.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  CHART_CDN_URL
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(
        ASSETS_TO_CACHE.map((url) => cache.add(url))
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((name) => {
          if (name !== CACHE_NAME) {
            return caches.delete(name);
          }
          return null;
        })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const reqUrl = new URL(event.request.url);

  // Nunca almacenar en caché consultas privadas de autenticación con Google Drive
  if (reqUrl.hostname.includes('googleapis.com') || reqUrl.hostname.includes('accounts.google.com')) {
    return;
  }

  // Estrategia Network-First: intenta obtener el archivo más reciente; si no hay red, entrega la copia en caché
  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        const isValidResponse =
          networkResponse &&
          networkResponse.status === 200 &&
          (networkResponse.type === 'basic' || event.request.url === CHART_CDN_URL);

        if (isValidResponse) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });
        }
        return networkResponse;
      })
      .catch(async () => {
        const exactMatch = await caches.match(event.request);
        if (exactMatch) return exactMatch;

        // Busca ignorando parámetros ?v=1.5 si estamos sin conexión
        const cleanMatch = await caches.match(event.request, { ignoreSearch: true });
        if (cleanMatch) return cleanMatch;

        if (event.request.mode === 'navigate') {
          return caches.match('./index.html');
        }
        return undefined;
      })
  );
});