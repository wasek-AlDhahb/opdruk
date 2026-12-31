/* Bewaart de app op het toestel. Verhoog VERSIE bij elke wijziging. */
const VERSIE = 'opdruk-16';
const KERN = ['./', 'app.css', 'app.js', 'teller.js', 'denker.js', 'live.js', 'account.js', 'manifest.webmanifest', 'icoon-180.png', 'sporter.webp', 'sporter-squat.webp', 'sporter-pullup.webp', 'baan.webp', 'fonts/archivo.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSIE).then(c => c.addAll(KERN.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('opdruk-') && x !== VERSIE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(n => {
    if (n.ok) { const k = n.clone(); caches.open(VERSIE).then(c => c.put(e.request, k)); }
    return n;
  })));
});
