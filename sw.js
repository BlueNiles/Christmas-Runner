// Holiday Rush offline cache (made by tools/build_sw.py; edit tools/sw.template.js instead).
// Code (the page and its scripts) comes from the network first, so updates show up straight
// away, and from the cache when offline. Models, pictures and sounds come from the cache and
// are refreshed in the background. High scores always go to the network.
const VERSION = '4fd82f8fb4';
const CACHE = 'holiday-rush-' + VERSION;
const FILES = [
 "./",
 "assets/abel.glb",
 "assets/city/b01.glb",
 "assets/city/b02.glb",
 "assets/city/b03.glb",
 "assets/city/b04.glb",
 "assets/city/b05.glb",
 "assets/city/b06.glb",
 "assets/city/b07.glb",
 "assets/city/b08.glb",
 "assets/city/b09.glb",
 "assets/city/b10.glb",
 "assets/cruz.glb",
 "assets/hannia.glb",
 "assets/hoka.glb",
 "assets/house.glb",
 "assets/houses/cabin.glb",
 "assets/houses/farmhouse.glb",
 "assets/houses/gingerbread.glb",
 "assets/houses/witch.glb",
 "assets/icons/apple-touch-icon.png",
 "assets/icons/icon-192.png",
 "assets/icons/icon-512.png",
 "assets/icons/maskable-512.png",
 "assets/isaiah.glb",
 "assets/karts/k02.glb",
 "assets/karts/k04.glb",
 "assets/karts/k06.glb",
 "assets/karts/k07.glb",
 "assets/karts/k14.glb",
 "assets/karts/k17.glb",
 "assets/karts/k20.glb",
 "assets/karts/k26.glb",
 "assets/lupe.glb",
 "assets/maria.glb",
 "assets/miles.glb",
 "assets/nicole.glb",
 "assets/obstacles/newyear-high.glb",
 "assets/obstacles/newyear-low.glb",
 "assets/obstacles/powwow-high.glb",
 "assets/obstacles/powwow-low.glb",
 "assets/perro.glb",
 "assets/pillo.glb",
 "assets/player.glb",
 "assets/portraits/Abel.webp",
 "assets/portraits/Cruz.webp",
 "assets/portraits/Hannia.webp",
 "assets/portraits/Hoka.webp",
 "assets/portraits/Isaiah.webp",
 "assets/portraits/L.webp",
 "assets/portraits/Lupe.webp",
 "assets/portraits/Maria.webp",
 "assets/portraits/Miles.webp",
 "assets/portraits/Nicole.webp",
 "assets/portraits/Perro.webp",
 "assets/portraits/Pillo.webp",
 "assets/portraits/Rico.webp",
 "assets/rico.glb",
 "assets/sounds/perro-bark.mp3",
 "assets/tracks/neon-ground.glb",
 "assets/tracks/neon-lake.glb",
 "assets/trains/christmas-coach.glb",
 "assets/trains/christmas-engine.glb",
 "assets/trains/christmas-freight.glb",
 "assets/trains/dead-coach.glb",
 "assets/trains/dead-engine.glb",
 "assets/trains/dead-freight.glb",
 "assets/trains/desert-coach.glb",
 "assets/trains/desert-engine.glb",
 "assets/trains/desert-freight.glb",
 "assets/trains/easter-coach.glb",
 "assets/trains/easter-engine.glb",
 "assets/trains/easter-freight.glb",
 "assets/trains/halloween-coach.glb",
 "assets/trains/halloween-engine.glb",
 "assets/trains/halloween-freight.glb",
 "assets/trains/jungle-coach.glb",
 "assets/trains/jungle-engine.glb",
 "assets/trains/jungle-freight.glb",
 "assets/trains/newyear-coach.glb",
 "assets/trains/newyear-engine.glb",
 "assets/trains/newyear-freight.glb",
 "assets/trains/powwow-coach.glb",
 "assets/trains/powwow-engine.glb",
 "assets/trains/powwow-freight.glb",
 "assets/trains/space-coach.glb",
 "assets/trains/space-engine.glb",
 "assets/trains/space-freight.glb",
 "index.html",
 "manifest.webmanifest",
 "src/areaprops.js",
 "src/arena.js",
 "src/bonushouses.js",
 "src/character.js",
 "src/chaser.js",
 "src/cheerpose.js",
 "src/chloe.js",
 "src/cruz.js",
 "src/festprops.js",
 "src/finale.js",
 "src/ghosts.js",
 "src/holidays.js",
 "src/jetpack.js",
 "src/kart.js",
 "src/kart_tracks.js",
 "src/landmark.js",
 "src/leaderboard.js",
 "src/main.js",
 "src/meshyobstacles.js",
 "src/missions.js",
 "src/music.js",
 "src/outfits.js",
 "src/party.js",
 "src/perrosit.js",
 "src/players.js",
 "src/powerup.js",
 "src/props.js",
 "src/rtdb.js",
 "src/sabotage.js",
 "src/skateboard.js",
 "src/spacegear.js",
 "src/trains.js",
 "src/tunnel.js",
 "src/world.js",
 "vendor/qrcode/qrcode.js",
 "vendor/three/LICENSE",
 "vendor/three/addons/loaders/GLTFLoader.js",
 "vendor/three/addons/utils/BufferGeometryUtils.js",
 "vendor/three/addons/utils/SkeletonUtils.js",
 "vendor/three/three.core.js",
 "vendor/three/three.module.js"
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('holiday-rush-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
const isCode = (url, req) => req.mode === 'navigate' || /\.(html|js|webmanifest)$/.test(url.pathname) || url.pathname.endsWith('/');
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (isCode(url, req)) {
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./'))));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => {
    const net = fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    });
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net;
  }));
});
