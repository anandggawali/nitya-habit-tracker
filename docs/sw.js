// Service Worker supporting PWA caching, Web Push (closed-app mobile alerts),
// and interactive Notification Shade actions: Done, Not Done, Snooze 10m, Skip.

const CACHE_NAME = 'nitya-shell-v8';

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

// Background Web Push handler — wakes the phone even when NityaM is closed!
self.addEventListener('push', (event) => {
  let payload = { title: 'NityaM Reminder', body: 'You have a scheduled habit check-in.' };
  try {
    if (event.data) payload = { ...payload, ...event.data.json() };
  } catch {
    if (event.data) payload.body = event.data.text();
  }
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      tag: payload.id || 'nitya-push',
      renotify: true,
      requireInteraction: true,
      vibrate: [250, 120, 250],
      data: { notifId: payload.id, habitId: payload.habitId, stage: payload.stage || 'pre' },
      actions: [
        { action: 'done', title: '✓ Done' },
        { action: 'not_done', title: '✕ Not Done' },
        { action: 'snooze', title: '⏱ Snooze 10m' }
      ]
    })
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
