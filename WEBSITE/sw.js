/**
 * Silent Key Service Worker (PWA) — v7.8.2
 * High-performance progressive caching, native offline shell, and auto-purge.
 * Uses Network-First for JavaScript scripts to prevent stale-cache lockups.
 */

const CACHE_NAME = 'silent-key-pwa-v7.8.10';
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

  // Bypass service worker entirely for login and auth to prevent COOP / ERR_FAILED
  if (url.pathname === '/login' || url.pathname === '/login.html') {
    return;
  }


  // Explicit SPA routes that require /app.html
  const isSpaClientRoute = url.origin === self.location.origin && (
    url.pathname === '/login' ||
    url.pathname === '/login.html' ||
    url.pathname.startsWith('/chat') ||
    url.pathname.startsWith('/conversation') ||
    url.pathname.startsWith('/admin') ||
    url.pathname.startsWith('/settings') ||
    url.pathname.startsWith('/setup') ||
    url.pathname.startsWith('/success') ||
    url.pathname.startsWith('/avatar') ||
    url.pathname === '/app' ||
    url.pathname === '/app.html'
  );

  if (isSpaClientRoute) {
    event.respondWith(
      caches.match('/app.html').then((cached) => cached || fetch('/app.html'))
    );
    return;
  }

  // Static/Public HTML pages: Network-first, NEVER fall back to /app.html or /chat
  const isNavigate = event.request.mode === 'navigate' ||
                     (event.request.headers.get('accept') && event.request.headers.get('accept').includes('text/html'));

  if (isNavigate) {
    event.respondWith(
      fetch(event.request)
        .then((networkRes) => {
          if (networkRes && networkRes.status === 200) {
            const clone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
            return networkRes;
          }
          if (networkRes && networkRes.status === 404) {
            return caches.match('/404.html').then((cached) => cached || fetch('/404.html'));
          }
          return networkRes;
        })
        .catch(() => caches.match(event.request).then((cached) => cached || caches.match('/404.html')))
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
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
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
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, networkResponse.clone())).catch(() => {});
        }
        return networkResponse;
      }).catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
    })
  );
});
