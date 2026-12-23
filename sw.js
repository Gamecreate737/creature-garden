// Lets the published game open without a signal after the first visit.
// Always tries the network first, so updates show up as soon as you are online.
const CACHE = 'creature-garden-v27';
const FILES = ['./', 'index.html', 'game.css', 'manifest.json', 'icon-180.png', 'icon-512.png',
  'js/main.js', 'js/draw.js', 'js/creature.js', 'js/rifts.js', 'js/trails.js', 'js/towns.js', 'js/gear.js', 'js/input.js',
  'data/styles.json', 'data/creatures.json', 'data/items.json', 'data/characters.json', 'data/maps.json', 'data/races.json', 'data/balance.json', 'data/enemies.json', 'data/adventures.json', 'data/themes.json', 'data/bosses.json', 'data/world.json'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).catch(() => { })); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || u.pathname.includes('/api/')) return;
  const key = u.origin + u.pathname;
  e.respondWith(
    fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(key, copy)); } return r; })
      .catch(() => caches.match(key).then(r => r || caches.match(new URL('index.html', self.registration.scope).href)))
  );
});
