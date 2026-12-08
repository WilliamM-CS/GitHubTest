/* Workout Builder offline support.
   Page, config and backend: network first so updates show up right away, cached copy when offline.
   Exercise data, demos and Firebase library: cached after first load. */
const V = 'wb-v16';
const CORE = ['./', 'index.html', 'data.json', 'backend.js', 'firebase-config.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const netFirst = async req => {
  const c = await caches.open(V);
  try { const r = await fetch(req); if (r.ok) c.put(req, r.clone()); return r; }
  catch (err) { const m = await c.match(req, { ignoreSearch: true }); if (m) return m; throw err; }
};
const cacheFirst = async req => {
  const c = await caches.open(V);
  const m = await c.match(req, { ignoreSearch: true });
  if (m) return m;
  const r = await fetch(req); if (r.ok) c.put(req, r.clone()); return r;
};
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === location.origin) {
    if (/\/ph\/f\d+\.json$/.test(u.pathname) || /data\.json$/.test(u.pathname) || /\.png$/.test(u.pathname)) { e.respondWith(cacheFirst(req)); return; }
    e.respondWith(netFirst(req)); return;
  }
  if (u.hostname === 'www.gstatic.com' && u.pathname.includes('/firebasejs/')) { e.respondWith(cacheFirst(req)); return; }
  if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') { e.respondWith(cacheFirst(req)); return; }
});
