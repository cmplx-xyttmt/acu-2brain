/* 2brain service worker — Phase 0 groundwork.
 * Strategy: network-first for navigations with a cached fallback, so the
 * app shell survives a dropped connection. Real offline (local data,
 * queued captures, /sync) is Phase 1 — this only keeps the shell alive. */
const SHELL = "2brain-shell-v1";

self.addEventListener("install", (e) => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  // never intercept the API — auth headers + freshness matter more than cache
  if (url.pathname.startsWith("/api") || url.origin !== self.location.origin) return;
  if (e.request.mode === "navigate") {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(SHELL).then((c) => c.put(e.request, copy));
          return res;
        })
        .catch(() => caches.match(e.request).then((hit) => hit ?? caches.match("/")))
    );
  }
});
