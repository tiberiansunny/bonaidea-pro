// network-first for HTML, cache-first for hashed assets
const C = 'ar-v1';
self.addEventListener('install', (e) => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/ws') || u.pathname.startsWith('/api')) return;
  if (u.pathname.includes('/assets/') && /-[A-Za-z0-9_-]{8}\./.test(u.pathname)) {
    e.respondWith(caches.open(C).then(async (c) => (await c.match(e.request)) || fetch(e.request).then((r) => { c.put(e.request, r.clone()); return r; })));
  } else {
    e.respondWith(fetch(e.request).then((r) => { const cl = r.clone(); caches.open(C).then((c) => c.put(e.request, cl)); return r; }).catch(() => caches.match(e.request)));
  }
});
