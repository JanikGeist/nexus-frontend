self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload;
  try {
    payload = event.data.json();
  } catch {
    payload = { title: 'New notification', body: event.data.text() };
  }

  event.waitUntil(
    self.registration.showNotification(payload.title || 'Nexus', {
      body: payload.body || '',
      icon: payload.icon || '/favicon.ico',
      badge: '/favicon.ico',
      // Where a click leads, e.g. an AI approval page. Only a path on this site.
      data: { url: typeof payload.url === 'string' && /^\/(?!\/)/.test(payload.url) ? payload.url : '/notifications' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/notifications', self.location.origin);
  // Never leave the site, whatever the payload said.
  const target = url.origin === self.location.origin ? url.href : new URL('/notifications', self.location.origin).href;
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('navigate' in client && 'focus' in client) {
          return client.navigate(target).then((c) => (c || client).focus());
        }
      }
      if (clients.openWindow) return clients.openWindow(target);
    }),
  );
});
