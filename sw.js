/*
 * Keeps the whole game on the phone so it runs without internet.
 * After changing any file, raise VERSION or phones will keep the old copy.
 */
const VERSION = 'valitaire-4';
const FILES = ['./', 'index.html', 'style.css', 'js/engine.js', 'js/deals.js', 'js/personal.js', 'js/party.js', 'js/ui.js',
  'manifest.json', 'icon-180.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION)
    .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  // Other games at the same address have caches too. Leave those alone.
  e.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((n) => n.startsWith('valitaire-') && n !== VERSION).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') { return; }
  e.respondWith(caches.open(VERSION)
    .then((cache) => cache.match(e.request, { ignoreSearch: true }))
    .then((hit) => hit || fetch(e.request)));
});
