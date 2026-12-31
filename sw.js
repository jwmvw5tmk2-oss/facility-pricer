// offline cache for the app shell (pricing data is never cached here; it lives with the signed-in session)
const CACHE = "hcp-2.87.0";
// the page is kept as "./" only: the host answers index.html with a redirect, and a redirected copy cannot open a page
const FILES = ["./", "manifest.webmanifest", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "logo.svg", "brand/logo-w.png", "brand/m-oct-w.png", "brand/m-flower-w.png", "brand/m-flower-f.png", "brand/m-dflower-w.png", "brand/m-oct-t.png", "brand/m-dflower-t.png", "brand/f-arch.png", "brand/f-star.png", "brand/f-najdi.png", "brand/f-sadu.png", "brand/f-grid.png", "js/hfce-equipment.js", "js/hfce-works.js", "js/hfce-dxf.js", "js/hfce-edu.js", "js/hfce-roads.js", "js/hfce-dev.js", "js/hfce-energy.js", "js/hfce-analysis.js", "js/hfce-items.js", "js/hfce-engine.js"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  const cached = () => caches.match(e.request, { ignoreSearch: true }).then(m => m || caches.match("./"));
  // a server error from the host (5xx) falls back to the saved copy like a lost connection, so a short hosting outage does not replace the app
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok && r.type === "basic") { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; }
    return r.status >= 500 ? cached().then(m => m || r) : r;
  }).catch(cached));
});
