const CACHE_NAME = 'study-analyzer-shell-v1';
const ROUTES = ['/', '/planner', '/admin', '/analyze', '/timer', '/train', '/learn'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const assets = new Set(['/offline.html', '/manifest.webmanifest', '/favicon.ico', '/icon.svg']);

    await Promise.all(ROUTES.map(async (route) => {
      try {
        const response = await fetch(route, { cache: 'reload' });
        if (!response.ok) return;
        const html = await response.clone().text();
        await cache.put(route, response.clone());

        for (const match of html.matchAll(/(?:src|href)="([^"]*\/_next\/static\/[^"]+)"/g)) {
          assets.add(new URL(match[1], self.location.origin).href);
        }
      } catch {
        // A route that cannot be fetched is still available through runtime caching later.
      }
    }));

    await Promise.all([...assets].map(async (asset) => {
      try {
        const response = await fetch(asset);
        if (response.ok) await cache.put(asset, response);
      } catch {
        // Optional assets are cached when they are first requested.
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith('study-analyzer-') && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok) {
          await cache.put(url.pathname, response.clone());
        }
        return response;
      } catch {
        return (await cache.match(url.pathname))
          || (await cache.match('/'))
          || (await cache.match('/offline.html'));
      }
    })());
    return;
  }

  if (url.pathname.startsWith('/_next/static/') || /\.(?:ico|svg|png|jpg|webp|woff2?)$/.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;

      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch {
        return Response.error();
      }
    })());
  }
});
