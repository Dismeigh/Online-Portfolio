// DayWeave's own service worker (scope /dayweave/). Keeps only the app's shell (page, script, styles, icons) for
// opening offline. Never stores anything from /api/: private data always comes fresh from the server.
const CACHE = 'dayweave-v4';
const SHELL = ['/dayweave/', '/dayweave/dayweave.css?v=3', '/dayweave/weave.js?v=4', '/dayweave/icons/icon-192.png', '/dayweave/icons/apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('dayweave-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  if (req.mode === 'navigate' && url.pathname.startsWith('/dayweave/')) {
    e.respondWith(fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put('/dayweave/', c)); } return r; }).catch(async () => (await caches.match('/dayweave/')) || Response.error()));
    return;
  }
  if (url.pathname.startsWith('/dayweave/') && /\.(css|js|png|svg|webmanifest)$/.test(url.pathname)) {
    e.respondWith(caches.open(CACHE).then(async c => { const hit = await c.match(req); const net = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit); return hit || net; }));
  }
});
