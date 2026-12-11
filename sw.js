importScripts("./offline-assets.js");
const cacheName = "ipedro-" + self.CATALOG_REVISION;

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(self.OFFLINE_ASSETS.map(path => new Request(path, {cache: "reload"})));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith("ipedro-") && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const requestUrl = new URL(request.url);
  if (request.method !== "GET" || requestUrl.origin !== self.location.origin) return;
  event.respondWith((async () => {
    // Cache storage can fail in some browser sessions. Let the request
    // reach the server even when storage is temporarily unavailable.
    try {
      const cache = await caches.open(cacheName);
      const key = request.mode === "navigate" ? "./index.html" : request;
      const cached = await cache.match(key);
      if (cached) return cached;
    } catch (error) {
      console.warn("Cache do Ipedro indisponível.", error);
    }

    try {
      return await fetch(request);
    } catch (error) {
      if (request.mode !== "navigate") throw error;
      return new Response(
        '<!doctype html><html lang="pt-BR"><meta charset="utf-8">' +
          '<meta name="viewport" content="width=device-width, initial-scale=1">' +
          '<title>Ipedro</title><main><h1>Não foi possível abrir o Ipedro</h1>' +
          '<p>Confira sua conexão e recarregue esta página.</p></main></html>',
        {status: 503, headers: {"Content-Type": "text/html; charset=utf-8"}},
      );
    }
  })());
});
