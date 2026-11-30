/* tradingdesk service worker — app shell cache.
 * Network-first for the app's own files (so deploys show up immediately),
 * falling back to the cache when offline. Market data (Deriv / Binance) is never cached. */
const CACHE = 'tradingdesk-shell-v4';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'vendor/lightweight-charts.js', 'js/deriv.js', 'js/sources.js', 'js/indicators.js', 'js/smc.js', 'js/icons.js', 'js/tools.js', 'js/drawings.js', 'js/app.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;           // APIs / websockets: straight to network
  e.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res.ok) { const c = await caches.open(CACHE); c.put(req, res.clone()); }
      return res;
    } catch {
      const hit = (await caches.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? await caches.match('index.html') : null);
      return hit || new Response('Offline', { status: 503, statusText: 'Offline' });
    }
  })());
});

// tapping an alert notification brings the app to the front (or opens it)
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const win = all.find((c) => c.url.startsWith(self.registration.scope));
    if (win) return win.focus();
    return self.clients.openWindow('./');
  })());
});
