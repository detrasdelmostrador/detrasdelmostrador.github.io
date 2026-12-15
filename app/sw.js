/* Detrás del Mostrador · service worker
   Guarda la app en el celular para que abra sin internet.
   Con internet trae siempre la última versión; sin internet usa la copia guardada.
   Los datos del negocio NO pasan por acá: quedan en el teléfono (localStorage). */
const VERSION = 'mostrador-v19';
const SHELL = [
  './', './index.html', './app.css?v=10', './almacen.js?v=1', './app.js?v=6', './surtidos.js?v=1', './stock.js?v=8', './escaner.js?v=2', './ayuda.js?v=4', './vendor/zxing.min.js?v=1', './pedidos.js?v=5', './turista.js?v=2', './peluqueria.js?v=2', './carta.html', './nube.css?v=5', './nube-config.js?v=5', './nube-api.js?v=7', './nube.js?v=9', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-192.png', './icons/maskable-512.png',
  './icons/apple-touch-icon.png', './icons/favicon-32.png', './como-se-usa.jpg?v=1',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const conTiempo = (p, ms) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('lento')), ms); p.then((r) => { clearTimeout(t); res(r); }, (e) => { clearTimeout(t); rej(e); }); });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const fonts = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== location.origin && !fonts) return;
  if (url.pathname.endsWith('.mp4')) return; // los videos van directo (el navegador los pide por partes)

  // Tipografías: la copia guardada, y si no hay, internet.
  if (fonts) {
    e.respondWith(caches.open(VERSION).then((c) => c.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone());
      return res;
    }))));
    return;
  }

  // La app: primero internet (para tener mejoras), si no hay o tarda, la copia guardada.
  const key = req.mode === 'navigate' ? './index.html' : req;
  e.respondWith(
    conTiempo(fetch(req), 4000).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(key, copy)); }
      return res;
    }).catch(() => caches.match(key, { ignoreSearch: req.mode === 'navigate' }).then((hit) => hit || caches.match(key, { ignoreSearch: true })))
  );
});
