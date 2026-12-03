// One-release cleanup: retain home-screen installation without cached pages.
function isHomeCache(name) {
  return name === 'tidy-home-pages' || name === 'tidy-home-assets' ||
    (/(^|-)precache-v\d+-|(^|-)runtime-|(^|-)googleAnalytics-/.test(name) && name.endsWith(self.registration.scope));
}
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil((async () => {
  try {
    const names = await caches.keys();
    await Promise.allSettled(names.filter(isHomeCache).map(name => caches.delete(name)));
    await self.clients.claim();
    const windows = await self.clients.matchAll({ type: 'window' });
    // Navigation waits for activation; awaiting it here deadlocks Chromium.
    // Start each refresh once, then finish activation so it can load the network page.
    windows.forEach(client => { void client.navigate(client.url).catch(() => {}); });
  } finally {
    await self.registration.unregister();
  }
})()));