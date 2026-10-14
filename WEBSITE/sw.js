/**
 * Silent Key Service Worker — v8.2.1 (Self-Unregistering & Cache Purge)
 * Removes stale service worker interceptions that caused mobile ERR_FAILED / blank loads.
 */
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .then(() => self.registration.unregister())
      .then(() => self.clients.matchAll({ type: "window" }))
      .then((clients) => {
        clients.forEach((client) => {
          if (client.url && "navigate" in client) {
            client.navigate(client.url).catch(() => {});
          }
        });
      })
  );
});
