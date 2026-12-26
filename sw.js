const CACHE_NAME = 'baypall-shell-v10';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './firebase-config.js',
  './css/styles.css',
  './js/app.js',
  './js/firebase-service.js',
  './js/store.js',
  './js/ui.js',
  './assets/logo.png',
  './assets/hero-sale.jpg',
  './assets/hero-lifestyle.jpg',
  './assets/hero-global.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Jangan cache request ke Firebase / CDN eksternal agar pembacaan/penulisan RTDB selalu akurat
  if (
    url.origin !== self.location.origin ||
    url.hostname.includes('firebase') ||
    url.hostname.includes('gstatic')
  ) {
    return;
  }

  event.respondWith(
    fetch(request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const copy = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return networkResponse;
      })
      .catch(() => caches.match(request).then((cached) => cached || caches.match('./index.html')))
  );
});
