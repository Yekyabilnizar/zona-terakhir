// Service worker: simpan file game di HP agar cepat dibuka dan tetap jalan tanpa internet.
const CACHE = 'zt-v40';
const FILES = [
  './', 'index.html', 'privasi.html', 'style.css', 'manifest.webmanifest',
  'vendor/three.min.js', 'vendor/gltf-bundle.js', 'assets/soldier.json',
  'js/log.js', 'js/core.js', 'js/models.js', 'js/rig.js', 'js/roads.js', 'js/world.js', 'js/streets.js', 'js/train.js', 'js/solid.js', 'js/zipline.js', 'js/details.js', 'js/fx.js', 'js/gear.js', 'js/entities.js', 'js/nav.js',
  'js/weather.js', 'js/vehicles.js', 'js/hud.js', 'js/lobby.js', 'js/profile.js', 'js/missions.js', 'js/viewmodel.js', 'js/music.js', 'js/drop.js', 'js/aim.js', 'js/main.js', 'js/training.js', 'js/guide.js', 'js/save.js', 'js/pwa.js',
  'icons/icon-192.png', 'icons/icon-512.png'
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// ambil versi terbaru dari internet kalau bisa, kalau tidak pakai simpanan
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then((r) => {
      if (r.ok) { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, cp)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
