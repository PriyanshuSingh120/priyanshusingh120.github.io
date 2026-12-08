// Name and version for caching (bumped to v2 to reset old cache)
const CACHE_NAME = 'prigames-cache-v2';

// Key files to pre-cache for immediate offline access
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './bg.png',
  'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&family=Space+Grotesk:wght@500;700&display=swap'
];

// Install Event: pre-cache shell assets
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[SW] Pre-caching offline pages and assets');
      return cache.addAll(ASSETS_TO_CACHE);
    }).then(() => self.skipWaiting())
  );
});

// Activate Event: remove stale/old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((name) => {
          if (name !== CACHE_NAME) {
            console.log('[SW] Clearing old cache:', name);
            return caches.delete(name);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch Event: Cache First, fallback to Network with dynamic caching
self.addEventListener('fetch', (event) => {
  // Don't intercept analytics or google ads requests
  const url = event.request.url;
  if (url.includes('google-analytics') || url.includes('googletagmanager') || url.includes('pagead2')) {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }

      // If not in cache, fetch from network and dynamically cache valid GET responses
      return fetch(event.request)
        .then((networkResponse) => {
          if (
            !networkResponse ||
            networkResponse.status !== 200 ||
            networkResponse.type !== 'basic' ||
            event.request.method !== 'GET'
          ) {
            return networkResponse;
          }

          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });

          return networkResponse;
        })
        .catch(() => {
          // If offline and request is an HTML page, serve cached index
          if (event.request.headers.get('accept')?.includes('text/html')) {
            return caches.match('./index.html');
          }
        });
    })
  );
});
// Fetch Event: Network-First, fallback to Cache when offline
self.addEventListener('fetch', (event) => {
  // Don't intercept analytics, google ads, or non-GET requests
  const url = event.request.url;
  if (
    event.request.method !== 'GET' ||
    url.includes('google-analytics') ||
    url.includes('googletagmanager') ||
    url.includes('pagead2')
  ) {
    return;
  }

  event.respondWith(
    // 1. Always try the network first so updates appear immediately
    fetch(event.request)
      .then((networkResponse) => {
        // Save a fresh copy into the cache if the response is valid
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }
        return networkResponse;
      })
      .catch(() => {
        // 2. Network failed (user is offline) -> fallback to Cache
        return caches.match(event.request).then((cachedResponse) => {
          if (cachedResponse) {
            return cachedResponse;
          }
          // If navigating to an HTML page that wasn't cached yet, serve index.html
          if (event.request.headers.get('accept')?.includes('text/html')) {
            return caches.match('./index.html');
          }
        });
      })
  );
});
