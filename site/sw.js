// After the first visit the app opens without a connection.
// App files come from the network when there is one; the big tracker files never change, so they come from the cache.
const NAME = 'silent-voice-2';
const FILES = ['./', 'style.css', 'app.js', 'draw.js', 'store.js', 'engine/index.js', 'engine/features.js', 'engine/segmenter.js', 'engine/model.js', 'engine/worker.js', 'icon.svg', 'manifest.webmanifest'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== NAME).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const net = () => fetch(e.request).then(r => { if (r.status === 200) { const copy = r.clone(); caches.open(NAME).then(c => c.put(e.request, copy)); } return r; });
  e.respondWith(url.pathname.includes('/vendor/') ? caches.match(e.request).then(r => r || net()) : net().catch(() => caches.match(e.request)));
});
