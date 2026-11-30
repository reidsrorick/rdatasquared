/* Quick Links Hub service worker.
 *
 * - Precaches the app shell so it works offline and installs as a PWA.
 * - Same-origin GETs use "stale-while-revalidate": instant from cache, quietly refreshed in the background,
 *   so a new deploy shows up on the next reload without any version bumping.
 * - data/default-links.js (the starter links) is network-first so edits to it appear promptly.
 * - Only used when hosted over https (GitHub Pages). Opening index.html from disk doesn't need or use it.
 *
 * Bump VERSION only if you want to force-drop every old cache.
 */
const VERSION = 'v1';
const CACHE = `qlh-${VERSION}`;

const SHELL = [
  './',
  'index.html',
  'css/styles.css',
  'js/util.js',
  'js/store.js',
  'js/dialogs.js',
  'js/app.js',
  'data/default-links.js',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/favicon-32.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('qlh-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // never touch third-party requests (e.g. favicons)

  // Share-target / bookmarklet launches carry a query string; serve the cached shell for them.
  const isPage = req.mode === 'navigate';
  const cacheKey = isPage ? new Request(new URL('./', self.registration.scope)) : req;

  if (url.pathname.endsWith('/data/default-links.js')) {
    event.respondWith(networkFirst(req));
  } else {
    event.respondWith(staleWhileRevalidate(event, req, cacheKey));
  }
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req, { cache: 'no-cache' });
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    return (await cache.match(req)) || Response.error();
  }
}

async function staleWhileRevalidate(event, req, cacheKey) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(cacheKey, { ignoreSearch: req.mode === 'navigate' });
  const refresh = fetch(req)
    .then((res) => {
      if (res.ok && res.type === 'basic') cache.put(cacheKey, res.clone());
      return res;
    })
    .catch(() => null);
  if (cached) {
    event.waitUntil(refresh);
    return cached;
  }
  return (await refresh) || (await cache.match('index.html')) || Response.error();
}
