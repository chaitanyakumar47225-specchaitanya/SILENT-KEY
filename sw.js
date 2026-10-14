/**
 * Silent Key Service Worker — v7.8.11 (Production Resilient)
 * Clean bypass for all application code, zero redirect interference, and instant auto-update.
 */

const CACHE_NAME = 'silent-key-v7.8.11';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.map((key) => {
        console.log('[SW] Purging cache:', key);
        return caches.delete(key);
      }))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);

  // 1. Cross-origin requests (Firebase, Google Auth, fonts, CDNs) — NEVER intercept
  if (url.origin !== self.location.origin) {
    return;
  }

  // 2. Bypass service worker ENTIRELY for application code, assets, login and auth
  // This allows the browser to natively load JS modules and CSS without SW latency or redirect lockups
  if (
    url.pathname.startsWith('/app/') ||
    url.pathname.startsWith('/assets/') ||
    url.pathname === '/login' ||
    url.pathname === '/login.html'
  ) {
    return;
  }

  // 3. Client-side SPA routes that render via /app.html
  const isSpaClientRoute = (
    url.pathname.startsWith('/chat') ||
    url.pathname.startsWith('/conversation') ||
    url.pathname.startsWith('/admin') ||
    url.pathname.startsWith('/settings') ||
    url.pathname.startsWith('/setup') ||
    url.pathname.startsWith('/success') ||
    url.pathname.startsWith('/avatar')
  );

  if (isSpaClientRoute) {
    event.respondWith(
      fetch('/app.html')
        .then((res) => res)
        .catch(() => caches.match('/app.html').then((cached) => cached || caches.match('/404.html')))
    );
    return;
  }

  // 4. Standard public HTML navigations (network-first, never fall back to /app.html)
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
            return res;
          }
          if (res && res.status === 404) {
            return caches.match('/404.html').then((cached) => cached || fetch('/404.html'));
          }
          return res;
        })
        .catch(() => caches.match(event.request).then((cached) => cached || caches.match('/404.html')))
    );
    return;
  }
});
