/* Tidy Nest — offline cache. Bump VERSION whenever files change. */
const VERSION = 'tidynest-v17';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css', 'js/art.js', 'js/cloths.js',
  'js/game.js', 'js/gift.js', 'js/levels.js', 'js/places.js', 'js/players.js', 'js/rules.js',
  'js/shapes.js', 'js/stages.js', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'assets/cloths/bathroom-corner.png',
  'assets/cloths/bathroom-runner.png', 'assets/cloths/bathroom-tub.png', 'assets/cloths/bedroom-corner.png', 'assets/cloths/bedroom-runner.png', 'assets/cloths/bedroom-sill.png', 'assets/cloths/garden-corner.png',
  'assets/cloths/garden-end.png', 'assets/cloths/garden-runner.png', 'assets/cloths/kitchen-corner.png', 'assets/cloths/kitchen-counter.png', 'assets/cloths/kitchen-runner.png', 'assets/cloths/livingRoom-corner.png',
  'assets/cloths/livingRoom-runner.png', 'assets/cloths/livingRoom-sofa.png', 'assets/items/alarm-clock.png', 'assets/items/apron.png', 'assets/items/bath-bomb.png', 'assets/items/bauble.png',
  'assets/items/bubble-bath.png', 'assets/items/candle.png', 'assets/items/candy-cane.png', 'assets/items/cherry-pie.png', 'assets/items/cloth-bathroom.png', 'assets/items/cloth-bedroom.png',
  'assets/items/cloth-garden.png', 'assets/items/cloth-kitchen.png', 'assets/items/cloth-livingRoom.png', 'assets/items/cocoa.png', 'assets/items/cookie-jar.png', 'assets/items/cookie-plate.png',
  'assets/items/cupcake.png', 'assets/items/fairy-lights.png', 'assets/items/gift-bag.png', 'assets/items/gingerbread-house.png', 'assets/items/gingerbread-man.png', 'assets/items/hairbrush.png',
  'assets/items/hand-mirror.png', 'assets/items/holly.png', 'assets/items/jam-jar.png', 'assets/items/jingle-bell.png', 'assets/items/kettle.png', 'assets/items/milk-jug.png',
  'assets/items/mitten.png', 'assets/items/nightlight.png', 'assets/items/nutcracker.png', 'assets/items/oven-mitt.png', 'assets/items/perfume.png', 'assets/items/potted-plant.png',
  'assets/items/present.png', 'assets/items/reindeer.png', 'assets/items/rolling-pin.png', 'assets/items/rubber-duck.png', 'assets/items/scarf.png', 'assets/items/shower-cap.png',
  'assets/items/slippers.png', 'assets/items/snow-globe.png', 'assets/items/soap.png', 'assets/items/sponge.png', 'assets/items/stocking.png', 'assets/items/storybook.png',
  'assets/items/teddy-bear.png', 'assets/items/toothbrush-cup.png', 'assets/items/towel.png', 'assets/items/toy-train.png', 'assets/items/whipped-cream.png', 'assets/items/whisk.png',
  'assets/items/yarn.png', 'assets/rooms/bathroom.jpg', 'assets/rooms/bedroom.jpg', 'assets/rooms/garden.jpg', 'assets/rooms/kitchen.jpg', 'assets/rooms/living-room.jpg',
  'assets/ui/all-tidy.png', 'assets/ui/back.png', 'assets/ui/burst.png', 'assets/ui/cloud.png', 'assets/ui/confetti-1.png', 'assets/ui/confetti-2.png',
  'assets/ui/confetti-3.png', 'assets/ui/confetti-4.png', 'assets/ui/heart.png', 'assets/ui/home.jpg', 'assets/ui/logo.png', 'assets/ui/node-done.png',
  'assets/ui/node-locked.png', 'assets/ui/node-open.png', 'assets/ui/nope.png', 'assets/ui/order.png', 'assets/ui/panel-inset.png', 'assets/ui/panel.png',
  'assets/ui/play.png', 'assets/ui/put-back.png', 'assets/ui/restart.png', 'assets/ui/shuffle.png', 'assets/ui/slot.png', 'assets/ui/snow-1.png',
  'assets/ui/snow-2.png', 'assets/ui/sound-off.png', 'assets/ui/sound-on.png', 'assets/ui/sparkle.png', 'assets/ui/star-empty.png', 'assets/ui/star-filled.png',
  'assets/ui/tray-full.png', 'assets/ui/tray.png', 'assets/ui/undo.png',
];
self.addEventListener('install', (e) => {
  // 'reload': store fresh copies from the server, never old ones the browser kept
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// network first (so updates arrive), cache as fallback (so it works offline).
// 'no-cache' makes the browser ask the server whether a file changed instead of reusing an
// old copy it kept, so a new version shows up on the next open.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const sameSite = new URL(e.request.url).origin === location.origin;
  e.respondWith(
    fetch(sameSite ? new Request(e.request.url, { cache: 'no-cache' }) : e.request).then((res) => {
      const copy = res.clone();
      caches.open(VERSION).then((c) => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
