// Service worker : l'appli s'ouvre aussi sans connexion.
// Réseau d'abord (toujours la dernière version en ligne), cache en secours hors-ligne.
const CACHE = 'kanban-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch {
      return (await cache.match(req)) || (req.mode === 'navigate' ? await cache.match('./') : undefined) || Response.error();
    }
  })());
});
