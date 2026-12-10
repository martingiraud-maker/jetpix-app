// Service worker JetPix : l'app handler reste utilisable avec un réseau faible en hangar.
// Stratégie : réseau d'abord pour les pages, cache d'abord pour les fichiers versionnés.
// Deux pages : le site vitrine (racine, index.html) et l'application (app.html, toutes les autres routes).
const CACHE = 'jetpix-v2'
const BASE = new URL(self.registration.scope).pathname
const SITE = BASE
const APP = BASE + 'app.html'
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll([APP, SITE, BASE + 'manifest.webmanifest', BASE + 'favicon.svg']))); self.skipWaiting() })
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))); self.clients.claim() })
self.addEventListener('fetch', (e) => {
  const req = e.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== location.origin) return
  if (req.mode === 'navigate') {
    const key = url.pathname === SITE || url.pathname === BASE + 'index.html' ? SITE : APP
    e.respondWith(fetch(req).then((r) => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(key, c)) } return r }).catch(() => caches.match(key)))
    return
  }
  if (url.pathname.startsWith(BASE + 'assets/')) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { const c = r.clone(); caches.open(CACHE).then((x) => x.put(req, c)); return r })))
  }
})
