// sw.js - Service Worker for 3D English Island PWA
self.addEventListener('install', function(event) {
  self.skipWaiting();
});

self.addEventListener('activate', function(event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', function(event) {
  // 保持預設網路連線，確保題庫與 Google 試算表成績即時同步
});