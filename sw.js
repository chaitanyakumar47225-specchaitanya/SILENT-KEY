/**
 * Silent Key Service Worker — v14.11.21 (True Background Web Push & PWA)
 * Supports:
 * 1. Background Web Push notifications (push event listener) with sound/vibration & actions.
 * 2. Notification click routing (notificationclick event listener) to focus or open chat route.
 * 3. Direct pass-through for all SPA routes (/chat, /settings, /setup, /admin, /avatar, /success, /login, /app)
 *    so Cloudflare Pages Pretty-URL 308 redirects never trigger ERR_FAILED in navigation requests.
 * 4. Redirect-safe network-first caching for public HTML pages.
 */

const CACHE_NAME = 'silent-key-v14.11.21';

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

// ── NOTIFICATION CLICK ROUTING ────────────────────────────────────────────────
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const action = event.action;
  const notifData = event.notification.data || {};
  const targetUrl = notifData.url || '/chat';

  if (action === 'decline') {
    return;
  }

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          if (client.url && !client.url.includes(targetUrl)) {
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

// Strip the redirected flag from followed fetch() responses so Chromium/Brave
// never aborts navigate requests with ERR_FAILED on Cloudflare 308 Pretty URLs.
async function cleanNavigationResponse(res) {
  if (!res || !res.redirected) return res;
  const body = await res.arrayBuffer();
  const headers = new Headers(res.headers);
  return new Response(body, {
    status: res.status,
    statusText: res.statusText,
    headers
  });
}

// ── FETCH INTERCEPTION & PASS-THROUGH ─────────────────────────────────────────
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);

  // 1. Cross-origin requests (Firebase, Google Auth, fonts, CDNs) — NEVER intercept
  if (url.origin !== self.location.origin) {
    return;
  }

  // 2. Bypass service worker ENTIRELY for application code, assets, APIs, and ALL SPA routes.
  //    Cloudflare Pages (_redirects + Pretty URLs) and Netlify (netlify.toml) serve these directly.
  if (
    url.pathname.startsWith('/app/') ||
    url.pathname === '/app' ||
    url.pathname === '/app.html' ||
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/login') ||
    url.pathname.startsWith('/chat') ||
    url.pathname.startsWith('/conversation') ||
    url.pathname.startsWith('/admin') ||
    url.pathname.startsWith('/settings') ||
    url.pathname.startsWith('/setup') ||
    url.pathname.startsWith('/success') ||
    url.pathname.startsWith('/avatar') ||
    url.pathname === '/sw.js'
  ) {
    return;
  }

  // 3. Standard public HTML navigations (network-first, redirect-safe)
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then(async (res) => {
          if (res && res.status === 404) {
            const cached404 = await caches.match('/404.html');
            if (cached404) return cleanNavigationResponse(cached404);
            const fresh404 = await fetch('/404.html');
            return cleanNavigationResponse(fresh404);
          }
          const cleanRes = await cleanNavigationResponse(res);
          if (cleanRes && cleanRes.status === 200) {
            const clone = cleanRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
          }
          return cleanRes;
        })
        .catch(() => caches.match(event.request).then((cached) => cached || caches.match('/404.html')))
    );
    return;
  }
});
