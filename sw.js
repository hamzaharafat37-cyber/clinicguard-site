// Lumio offline support: network first (always fresh when online), cached copy when offline.
// API calls are never cached.
const CACHE = 'lumio-v11';
const SHELL = ['./', 'index.html', 'home.css', 'home.js', 'when.js', 'privacy.html', 'manifest.webmanifest', 'icons/icon-192.png', 'app/', 'app/app.css', 'app/app.js', 'app/town3d.js', 'app/island-core.js', 'app/island3d.js', 'app/ritual-core.js', 'app/ritual.js', 'app/focus-window.js', 'app/window-print.js', 'app/window-print.css'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('lumio-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(
    fetch(e.request)
      .then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return res; })
      .catch(() => caches.match(e.request).then(hit => hit || (e.request.mode === 'navigate' ? caches.match(url.pathname.startsWith('/app') ? 'app/' : 'index.html') : undefined)))
  );
});
