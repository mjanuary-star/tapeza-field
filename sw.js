/* Tapeza Field service worker: the app works offline; map tiles you have viewed or saved stay available. */
const APP = "tapeza-field-v2.9.4";
const TILES = "tapeza-tiles-v1";
const FILES = ["./", "./index.html", "./app.js", "./manifest.webmanifest", "./vendor/leaflet.js", "./vendor/leaflet.css",
  "./vendor/jszip.min.js", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png", "./apple-touch-icon.png"];
const MODELS = "tapeza-models-v1";        // kept across app updates (24 MB, downloaded once)
const TILE_HOSTS = ["server.arcgisonline.com", "tile.openstreetmap.org", "tile.opentopomap.org", "tiles.macrostrat.org"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== APP && k !== TILES && k !== MODELS).map(k => caches.delete(k))))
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
    if (u.pathname.includes("/projects/")) {
      // locked project files: always from the site (the app keeps its own copy once loaded)
      e.respondWith(fetch(e.request, {cache: "no-cache"}).catch(() => new Response("", {status: 504})));
      return;
    }
    // the app itself: open at once from the phone, fetch the newest copy in the background for next time
    const key = u.origin + u.pathname;          // one copy per file, whatever ?v= the page asks with
    if (/\/(models|vendor\/ort)\//.test(u.pathname)) {   // the photo model never changes under the same name: keep it, no re-download
      e.respondWith(caches.open(MODELS).then(async c => (await c.match(key)) || fetch(e.request).then(r => { if (r.ok) c.put(key, r.clone()); return r; })));
      return;
    }
    e.respondWith(caches.open(APP).then(async c => {
      const hit = await c.match(key) || (e.request.mode === "navigate" ? await c.match("./index.html") : null);
      const before = hit ? hit.clone() : null;
      const net = fetch(e.request, {cache: "no-cache"}).then(async r => {
        if (r.ok) {
          const watch = /app\.js|index\.html|\/$/.test(u.pathname);
          const old = before && watch ? await before.text().catch(() => "") : "";
          await c.put(key, r.clone());
          if (hit && watch && old !== await r.clone().text()) {
            (await self.clients.matchAll()).forEach(cl => cl.postMessage({type: "updated"}));
          }
        }
        return r;
      });
      if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
      return net.catch(() => caches.match("./index.html"));
    }));
  }
});
self.addEventListener("message", e => {
  if (e.data && e.data.type === "skip") self.skipWaiting();
});
