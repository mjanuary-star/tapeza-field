/* Tapeza Field service worker: the app works offline; map tiles you have viewed or saved stay available. */
const APP = "tapeza-field-v1.6.2";
const TILES = "tapeza-tiles-v1";
const FILES = ["./", "./index.html", "./app.js", "./manifest.webmanifest", "./vendor/leaflet.js", "./vendor/leaflet.css",
  "./vendor/jszip.min.js", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png", "./apple-touch-icon.png"];
const TILE_HOSTS = ["server.arcgisonline.com", "tile.openstreetmap.org", "tile.opentopomap.org", "tiles.macrostrat.org"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== APP && k !== TILES).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (TILE_HOSTS.some(h => u.hostname.endsWith(h))) {
    // map tiles: from the phone first, else the network (and keep a copy)
    e.respondWith(caches.open(TILES).then(async c => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      try {
        const r = await fetch(e.request);
        if (r.ok || r.type === "opaque") c.put(e.request, r.clone());
        return r;
      } catch (err) {
        return new Response("", {status: 504});
      }
    }));
    return;
  }
  if (u.origin === location.origin) {
    // the app itself: network first so updates arrive, the saved copy when offline
    e.respondWith(fetch(e.request, {cache: "no-cache"}).then(r => {
      if (r.ok) caches.open(APP).then(c => c.put(e.request, r.clone()));
      return r;
    }).catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match("./index.html"))));
  }
});
self.addEventListener("message", e => {
  if (e.data && e.data.type === "skip") self.skipWaiting();
});
