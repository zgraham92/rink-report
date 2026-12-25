// Network first, so schedules are always fresh online; the last copy is used offline.
const CACHE = 'skate-scout-v50';
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'sheet.js', 'avatar.js', 'vendor/supabase.js', 'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css', 'manifest.webmanifest',
  'data/rinks.json', 'data/sessions.json', 'data/closures.json', 'data/city_events.json', 'icons/icon-192.png',
  'fonts/barlow-latin-400-normal.woff2', 'fonts/barlow-latin-500-normal.woff2', 'fonts/barlow-latin-600-normal.woff2',
  'fonts/barlow-latin-700-normal.woff2', 'fonts/barlow-condensed-latin-600-normal.woff2', 'fonts/barlow-condensed-latin-700-normal.woff2',
  'fonts/barlow-condensed-latin-800-italic.woff2'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  // Always ask the server whether a file changed (a quick check), so new versions show up straight away.
  event.respondWith(
    fetch(event.request.url, { cache: 'no-cache', credentials: 'same-origin' })
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true })
        .then((hit) => hit || caches.match('index.html')))
  );
});

// Closure alerts (supabase/functions/closure-alerts): show the one that came in, and open its rink when tapped.
self.addEventListener('push', (event) => {
  let m = {};
  try { m = event.data.json(); } catch (e) { /* shown as a plain notice below */ }
  event.waitUntil(self.registration.showNotification(m.title || 'Skate Scout', {
    body: m.body || 'There is news about one of your saved rinks.',
    icon: 'icons/icon-192.png',
    data: { url: m.url || '#home' }
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data.url, self.registration.scope).href;
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then((open) => {
    const app = open.find((c) => c.url.startsWith(self.registration.scope));
    if (!app) return self.clients.openWindow(url);
    return app.focus().then((c) => c.navigate(url)).catch(() => self.clients.openWindow(url));
  }));
});
