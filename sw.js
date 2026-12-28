/* ==========================================================================
   منصة طلبة هندسة الذكاء الاصطناعي — Service Worker (PWA + Web Push)
   ========================================================================== */

const CACHE_NAME = 'iu-ai-portal-shell-v2';
const APP_SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'assets/css/tailwind.min.css',
  'assets/css/styles.css',
  'assets/vendor/lucide.min.js',
  'assets/js/data.js',
  'assets/js/app.js',
  'assets/images/islamic-university-logo.jpg',
  'assets/images/ai-dept-logo.jpg',
  'assets/images/icon-192.png',
  'assets/images/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Skip cross-origin API calls & fonts from SW cache manipulation
  if (url.origin !== self.location.origin) return;
  // Never cache dynamic ZIP downloads or live JSON data aggressively
  if (url.pathname.endsWith('.zip')) return;

  const isDocumentOrAsset =
    req.mode === 'navigate' ||
    url.pathname.endsWith('.html') ||
    url.pathname.endsWith('.json') ||
    url.pathname.endsWith('.webmanifest') ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.css');

  if (isDocumentOrAsset) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok && !url.pathname.endsWith('portal-state.json')) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      });
    })
  );
});

/* Background Web Push Handler (works even when app & browser are closed) */
self.addEventListener('push', (event) => {
  let payload = {
    title: 'منصة هندسة الذكاء الاصطناعي',
    body: 'لديك تنبيه جديد من المنصة.',
    tab: 'dashboard',
    tag: 'iu-ai-portal'
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = { ...payload, ...parsed };
      }
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  const options = {
    body: String(payload.body || ''),
    icon: 'assets/images/icon-192.png',
    badge: 'assets/images/icon-192.png',
    dir: 'rtl',
    lang: 'ar',
    tag: String(payload.tag || 'iu-ai-portal'),
    renotify: true,
    vibrate: [150, 80, 150],
    data: { tab: String(payload.tab || 'dashboard') }
  };

  event.waitUntil(
    self.registration.showNotification(String(payload.title || 'منصة هندسة الذكاء الاصطناعي'), options)
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetTab = (event.notification.data && event.notification.data.tab) || 'dashboard';
  const targetUrl = `./?tab=${encodeURIComponent(targetTab)}`;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client && client.url.includes(self.registration.scope)) {
          client.postMessage({ type: 'OPEN_TAB', tab: targetTab });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
