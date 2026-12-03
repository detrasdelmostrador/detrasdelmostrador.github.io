/* Mi Panel · guarda el panel en el celular para que abra sin internet.
   Las fichas y las fotos NO pasan por acá: quedan en el teléfono (IndexedDB). */
const VERSION = 'panel-v5';
const SHELL = [
  './', './index.html', './panel.css?v=2', './panel.js?v=2', './calle.js?v=4', './manifest.webmanifest',
  '../app/app.css', '../app/nube.css', '../app/nube-config.js', '../app/nube-api.js',
  '../app/icons/icon-192.png', '../app/icons/favicon-32.png',
];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('panel-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const fonts = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== location.origin && !fonts) return;
  // Primero internet (para tener lo último); si no hay, la copia guardada
  e.respondWith(fetch(req).then((res) => {
    if (res && (res.ok || res.type === 'opaque')) { const cp = res.clone(); caches.open(VERSION).then((c) => c.put(req, cp)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: false }).then((hit) => hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined))));
});
