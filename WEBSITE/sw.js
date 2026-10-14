/**
 * Silent Key Service Worker — v8.1.0 (Zero-Redirect Edge Native)
 * Lets Cloudflare Pages natively serve all routes and JS modules without redirect conflicts.
 */

const CACHE_NAME = "silent-key-v8.1.0";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.map((key) => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

// No fetch interception that rewrites URLs to /app.html (which triggers Cloudflare 308 redirects
// and causes ERR_FAILED on mobile browsers when re-opening ?connect= links).
