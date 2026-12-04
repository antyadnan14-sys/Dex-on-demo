/* DEX ON DEMO Service Worker — PWA & Web Push Market Cap Alerts */

const CACHE_NAME = 'dexondemo-shell-v3';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll([
        '/manifest.webmanifest',
        '/app-icon.png',
        '/pwa-192x192.png',
        '/pwa-badge-96x96.png',
        '/pwa-512x512.png'
      ]).catch(() => undefined)
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Never cache API calls, external market APIs, or push endpoints
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) {
    return;
  }

  // Network-first for HTML navigations so updates load immediately, cache fallback when offline
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(() => caches.match('/'))
    );
    return;
  }

  // Stale-while-revalidate for static icon/manifest assets
  if (
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.webmanifest') ||
    url.pathname.endsWith('.ico')
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const fetched = fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        }).catch(() => cached);
        return cached || fetched;
      })
    );
  }
});

function resolveOriginAssetUrl(assetPath, fallbackPath) {
  const chosen = typeof assetPath === 'string' && assetPath.trim() ? assetPath.trim() : fallbackPath;
  try {
    const resolved = new URL(chosen, self.location.origin);
    if (resolved.origin === self.location.origin || resolved.protocol === 'https:') {
      return resolved.href;
    }
  } catch {
    // Fall back to default app asset on current origin
  }
  return new URL(fallbackPath, self.location.origin).href;
}

self.addEventListener('push', (event) => {
  let payload = {
    title: 'DEX ON DEMO',
    body: 'Token market cap target reached!',
    icon: '/pwa-192x192.png',
    badge: '/pwa-badge-96x96.png',
    tag: 'dexondemo-mc-alert',
    data: {
      url: '/?tab=tracker',
      tokenAddress: '',
      alertId: '',
    },
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        ...payload,
        ...parsed,
        data: {
          ...payload.data,
          ...(parsed && parsed.data ? parsed.data : {}),
        },
      };
    } catch {
      const text = event.data.text();
      if (text) {
        payload.body = text;
      }
    }
  }

  const cleanTitle = (typeof payload.title === 'string' && payload.title.trim())
    ? payload.title.trim()
    : 'DEX ON DEMO';
  const officialIcon = resolveOriginAssetUrl('/pwa-192x192.png', '/pwa-192x192.png');
  const officialBadge = resolveOriginAssetUrl(payload.badge, '/pwa-badge-96x96.png');

  event.waitUntil(
    self.registration.showNotification(cleanTitle, {
      body: payload.body,
      icon: officialIcon,
      badge: officialBadge,
      tag: payload.tag || 'dexondemo-mc-alert',
      renotify: false,
      vibrate: [120, 60, 120],
      data: payload.data,
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const data = event.notification.data || {};
  const tokenAddress = typeof data.tokenAddress === 'string' ? data.tokenAddress : '';
  const alertId = typeof data.alertId === 'string' ? data.alertId : '';
  const targetUrl =
    typeof data.url === 'string' && data.url
      ? data.url
      : tokenAddress
      ? `/?tab=tracker&token=${encodeURIComponent(tokenAddress)}`
      : '/?tab=tracker';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          return client.focus().then((focused) => {
            const targetClient = focused || client;
            if (targetClient && 'postMessage' in targetClient) {
              targetClient.postMessage({
                type: 'OPEN_TRACKED_TOKEN',
                tokenAddress,
                alertId,
                url: targetUrl,
              });
            }
            return targetClient;
          });
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin) && 'postMessage' in client) {
          client.postMessage({ type: 'PUSH_SUBSCRIPTION_CHANGED' });
        }
      }
    })
  );
});
