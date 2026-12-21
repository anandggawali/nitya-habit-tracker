// Service Worker supporting PWA caching and interactive Notification Shade actions
// Actions: "Done", "Not Done", "Snooze 10m", "Skip"
// Works both with the full Node.js backend AND in static GitHub Pages HTTPS demo mode!

const CACHE_NAME = 'nitya-shell-v3';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(['./', './index.html', './css/tokens.css', './css/layout.css', './css/components.css']).catch(() => {})
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.pathname.includes('/api/')) return;
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});

// Handle direct action clicks from OS / mobile Notification Shade
self.addEventListener('notificationclick', (event) => {
  const notification = event.notification;
  const data = notification.data || {};
  const action = event.action; // 'done' | 'not_done' | 'snooze' | 'skip' | ''
  notification.close();

  const isStaticHost = self.location.hostname.endsWith('.github.io');

  if (action && data.notifId) {
    event.waitUntil((async () => {
      if (!isStaticHost) {
        try {
          await fetch(`./api/notifications/${encodeURIComponent(data.notifId)}/action`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ action })
          });
        } catch {}
      }
      const allClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of allClients) {
        client.postMessage({ type: 'NITYA_NOTIF_ACTIONED', notifId: data.notifId, action, handledByServer: !isStaticHost });
      }
    })());
    return;
  }

  // Default tap: focus existing window or open app
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const c of clients) {
        if ('focus' in c) return c.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow('./');
    })
  );
});
