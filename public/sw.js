// Service worker JetPix : l'app handler reste utilisable avec un réseau faible en hangar.
// Stratégie : réseau d'abord pour les pages, cache d'abord pour les fichiers versionnés.
const CACHE = 'jetpix-v1'
const BASE = new URL(self.registration.scope).pathname
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll([BASE, BASE + 'manifest.webmanifest', BASE + 'favicon.svg']))); self.skipWaiting() })
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))); self.clients.claim() })
self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((r) => { const c = r.clone(); caches.open(CACHE).then((x) => x.put(BASE, c)); return r }).catch(() => caches.match(BASE)))
    return
  }
  if (new URL(req.url).pathname.startsWith(BASE + 'assets/')) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { const c = r.clone(); caches.open(CACHE).then((x) => x.put(req, c)); return r })))
  }
})
