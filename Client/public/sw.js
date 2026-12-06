const CACHE_NAME = 'civicfix-shell-v1';
const APP_SHELL = [
  '/',
  '/index.html',
  '/offline.html',
  '/manifest.webmanifest',
  '/civicfix-icon.svg',
  '/icon-192.png',
  '/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      const indexResponse = await fetch('/index.html', { cache: 'reload' });
      if (!indexResponse.ok) throw new Error('Could not load the CivicFix app shell');

      const html = await indexResponse.clone().text();
      await cache.put('/index.html', indexResponse);
      const assetPaths = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)]
        .map((match) => match[1])
        .filter((path) => path.startsWith('/assets/'));

      await cache.addAll([...APP_SHELL.filter((path) => path !== '/index.html'), ...assetPaths]);
    })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith('civicfix-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy));
          }
          return response;
        })
        .catch(async () => (
          await caches.match('/index.html') ||
          await caches.match('/') ||
          await caches.match('/offline.html')
        ))
    );
    return;
  }

  const isAppAsset = url.pathname.startsWith('/assets/') ||
    /\.(?:js|css|svg|png|ico|webmanifest|woff2?)$/i.test(url.pathname);
  if (!isAppAsset) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
