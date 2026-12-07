/**
 * Silent Key Service Worker (PWA) — v7.8.2
 * High-performance progressive caching, native offline shell, and auto-purge.
 * Uses Network-First for JavaScript scripts to prevent stale-cache lockups.
 */

const CACHE_NAME = 'silent-key-pwa-v7.8.2';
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
      .then(async (cache) => {
        await Promise.allSettled(
          PRECACHE_ASSETS.map(async (asset) => {
            try {
              const res = await fetch(asset);
              if (res && res.status === 200) {
                await cache.put(asset, res);
              }
            } catch (e) {
              console.debug('[SW] Precache asset skipped:', asset);
            }
          })
        );
      })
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

  // CRITICAL FIX: Cross-origin requests (e.g. Unsplash, Wikimedia, Shutterstock, Google Images)
  // MUST NEVER be intercepted by the SPA navigation router or offline cache!
  // Allowing them to bypass the service worker ensures native binary image decoding.
  if (url.origin !== self.location.origin) {
    return;
  }

  // Direct SPA Client Route resolution: Never query static server for client-side routes (prevents 404 in Network tab)
  const isSpaClientRoute = url.origin === self.location.origin && (
    url.pathname.startsWith('/chat') ||
    url.pathname.startsWith('/conversation') ||
    url.pathname.startsWith('/admin') ||
    url.pathname.startsWith('/settings') ||
    url.pathname.startsWith('/setup') ||
    url.pathname.startsWith('/success') ||
    url.pathname.startsWith('/avatar') ||
    url.pathname === '/app'
  );

  if (isSpaClientRoute) {
    event.respondWith(
      caches.match('/app.html').then((cached) => cached || fetch('/app.html'))
    );
    return;
  }

  // HTML navigation fallback (handles other SPA routes with or without extension, 404 & MIME fallback)
  const isNavigate = event.request.mode === 'navigate' ||
                     (event.request.headers.get('accept') && event.request.headers.get('accept').includes('text/html')) ||
                     (url.origin === self.location.origin && !url.pathname.includes('.') && !url.pathname.startsWith('/api'));

  if (isNavigate) {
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

  // Performance optimization: on localhost/127.0.0.1, bypass service worker for scripts to prevent Live Server queue contention
  const isScript = url.pathname.endsWith('.js');
  const isLocalhost = url.hostname === '127.0.0.1' || url.hostname === 'localhost';

  if (isLocalhost && isScript) {
    return;
  }

  if (isScript) {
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
