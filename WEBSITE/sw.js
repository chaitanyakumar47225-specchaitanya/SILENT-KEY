/**
 * Silent Key Service Worker (PWA) — v7.1.0
 * High-performance progressive caching, native offline shell, and auto-purge.
 * Uses Network-First for JavaScript scripts to prevent stale-cache lockups.
 */

const CACHE_NAME = 'silent-key-pwa-v7.3.0';
const PRECACHE_ASSETS = [
  '/',
  '/app.html',
  '/icon-192.png',
  '/icon-512.png',
  '/favicon.ico',
  '/favicon.svg',
  '/public-v5.10.12.min.css',
  '/app/styles/theme.css'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => {
          console.log('[SW] Purging outdated cache:', key);
          return caches.delete(key);
        })
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);

  // HTML navigation fallback (with SPA 404 & MIME-type fallback for localhost and offline)
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((networkRes) => {
          const contentType = networkRes ? (networkRes.headers.get('content-type') || '') : '';
          const isHtml = contentType.includes('text/html');
          if (!networkRes || networkRes.status === 404 || !isHtml) {
            return caches.match('/app.html').then((cached) => cached || fetch('/app.html'));
          }
          return networkRes;
        })
        .catch(() => caches.match('/app.html').then((cached) => cached || fetch('/app.html')))
    );
    return;
  }

  // Network-first for JavaScript scripts and localhost development
  // Guarantees developers and users immediately receive new code updates
  const isScript = url.pathname.endsWith('.js');
  const isLocalhost = url.hostname === '127.0.0.1' || url.hostname === 'localhost';

  if (isScript || isLocalhost) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // Cache-first with background revalidation for static media (images, fonts, css)
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const fetchPromise = fetch(event.request).then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, networkResponse.clone()));
        }
        return networkResponse;
      }).catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
    })
  );
});
