/**
 * Silent Key Service Worker — v14.9.788 (True Background Web Push & PWA)
 * Supports:
 * 1. Background Web Push notifications (push event listener) with sound/vibration & actions.
 * 2. Notification click routing (notificationclick event listener) to focus or open chat route.
 * 3. Network-first public page caching with instant auto-update and client claim.
 * 4. Pass-through for /app/, /assets/, /api/, and Firebase auth.
 */

const CACHE_NAME = 'silent-key-v14.9.788';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            console.log('[SW] Purging outdated cache:', key);
            return caches.delete(key);
          }
        })
      )
    ).then(() => self.clients.claim())
  );
});

// ── TRUE BACKGROUND WEB PUSH NOTIFICATIONS ───────────────────────────────────
self.addEventListener('push', (event) => {
  let data = {};
  if (event.data) {
    try {
      data = event.data.json();
    } catch {
      data = { title: 'Silent Key', body: event.data.text() };
    }
  }

  const title = data.title || 'Silent Key Notification';
  const isCall = data.type === 'call' || title.includes('Call');
  const options = {
    body: data.body || 'You have a new encrypted message.',
    icon: data.icon || '/favicon-32.png',
    badge: data.badge || '/favicon-16.png',
    tag: data.tag || (isCall ? 'silent-key-incoming-call' : 'silent-key-msg'),
    data: {
      url: data.url || '/chat',
      convId: data.convId || '',
      type: data.type || 'message'
    },
    vibrate: isCall ? [300, 150, 300, 150, 300] : [150, 80, 150],
    renotify: true,
    requireInteraction: isCall,
    actions: isCall
      ? [
          { action: 'answer', title: '🟢 Answer' },
          { action: 'decline', title: '🔴 Decline' }
        ]
      : [
          { action: 'open', title: '💬 Open Chat' }
        ]
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const targetUrl = data.url || '/chat';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url && 'focus' in client) {
          if ('navigate' in client && targetUrl) {
            client.navigate(targetUrl).catch(() => {});
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});

// ── FETCH INTERCEPTION & PASS-THROUGH ─────────────────────────────────────────
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);

  // 1. Cross-origin requests (Firebase, Google Auth, fonts, CDNs) — NEVER intercept
  if (url.origin !== self.location.origin) {
    return;
  }

  // 2. Bypass service worker ENTIRELY for application code, assets, APIs, and auth
  if (
    url.pathname.startsWith('/app/') ||
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/api/') ||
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
