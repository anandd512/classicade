/*
 * Classicade service worker: the app keeps working offline.
 *   - pages: network first, falling back to the cached app shell
 *   - /assets/* (hashed, immutable): cache first
 *   - puzzle levels (/bank/<game>/<level>.json) and word lists: stale-while-revalidate
 *   - /api/* and sockets: never cached
 */
const VERSION = 'v1';
const SHELL = `classicade-shell-${VERSION}`;
const DATA = `classicade-data-${VERSION}`;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(SHELL).then(c => c.addAll(['/', '/manifest.webmanifest', '/favicon.svg'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => !k.endsWith(VERSION)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const staleWhileRevalidate = async (req, cacheName) => {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  const fresh = fetch(req).then(res => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => hit);
  return hit || fresh;
};

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) {
    // Web fonts: cache first, they never change.
    if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) event.respondWith(staleWhileRevalidate(req, DATA));
    return;
  }
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io')) return;
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).then(res => {
      if (res.ok) caches.open(SHELL).then(c => c.put('/', res.clone()));
      return res;
    }).catch(() => caches.match('/').then(r => r || caches.match(req))));
    return;
  }
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => { if (res.ok) caches.open(SHELL).then(c => c.put(req, res.clone())); return res; })));
    return;
  }
  if (/^\/bank\/[a-z]+\/[1-5]\.json$/.test(url.pathname) || url.pathname.startsWith('/words/') || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/og/')) {
    event.respondWith(staleWhileRevalidate(req, DATA));
  }
});
