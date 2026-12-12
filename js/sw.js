// sw.js - Super Fun 3D 英語島 Service Worker
const CACHE_NAME = 'superfun-3d-island-v1';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/style.css',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './js/app-core.js',
  './js/practice-modes.js',
  './js/official-exam.js',
  './js/teacher-admin.js',
  './js/world-3d-engine.js',
  './js/bgm-manager.js',
  './js/pwa-qr-manager.js'
];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return Promise.allSettled(CORE_ASSETS.map(url => cache.add(url)));
    })
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Google Apps Script API 與天氣 API 永遠走網路，不快取
  if (url.hostname.includes('script.google.com') || url.hostname.includes('open-meteo.com') || url.hostname.includes('cwa.gov.tw')) {
    return;
  }

  // 同源靜態資源：網路優先，失敗時退回快取
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
  }
});
