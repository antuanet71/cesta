// Guarda la app para que abra sin cobertura. Los datos van siempre al servidor.
const CACHE = 'cesta-v5';
const FILES = ['./', 'index.html', 'style.css', 'voz.js', 'app.js', 'voz.html', 'manifest.json', 'icon-192.png',
  'logos/mercadona.png', 'logos/lidl.png', 'logos/aldi.png', 'logos/alimerka.png', 'logos/froiz.png', 'logos/gadis.png', 'logos/elcorte.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // Red primero (para recibir cambios), caché si no hay conexión.
  // La página siempre se pide al servidor; el resto, comprobando si hay versión nueva
  const req = e.request.mode === 'navigate' ? fetch(e.request) : fetch(e.request, { cache: 'no-cache' });
  e.respondWith(req.then(r => { const c = r.clone(); caches.open(CACHE).then(ca => ca.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
