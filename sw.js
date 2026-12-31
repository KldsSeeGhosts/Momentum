// Keeps the whole app on the phone so it opens with no signal.
const CACHE = 'momentum-v3.0.0';
const FILES = ['./', './index.html', './styles.css', './fonts/archivo.woff2', './manifest.webmanifest', './js/engine.js', './js/plates.js', './js/data.js', './js/share.js', './js/store.js', './js/anatomy.js', './js/art.js', './js/ui.js', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('momentum') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
