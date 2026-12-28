const CACHE = "familia-rodriguez-v46";
const SHELL = [
  "./",
  "./index.html",
  "./gastos.html",
  "./comparacion.html",
  "./lista.html",
  "./biblia.html",
  "./metas.html",
  "./vuelos.html",
  "./css/hub.css",
  "./css/menu.css",
  "./css/gastos.css",
  "./css/comparacion.css",
  "./css/lista.css",
  "./css/biblia.css",
  "./css/metas.css",
  "./css/vuelos.css",
  "./js/hub.js",
  "./js/hub-live.js",
  "./js/menu.js",
  "./js/biblia.js",
  "./js/biblia-catalog.js",
  "./js/biblia-gateway.js",
  "./js/gastos.js",
  "./js/comparacion.js",
  "./js/lista.js",
  "./js/prices.js",
  "./js/money.js",
  "./js/sync.js",
  "./js/relay.js",
  "./js/ocr.js",
  "./js/analysis.js",
  "./js/metas.js",
  "./js/vuelos.js",
  "./manifest.webmanifest"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (event.request.method !== "GET" || url.pathname.startsWith("/api/")) return;
  event.respondWith(
    fetch(event.request).then((response) => {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(event.request, copy));
      return response;
    }).catch(() => caches.match(event.request).then((cached) => cached || caches.match("./index.html")))
  );
});
