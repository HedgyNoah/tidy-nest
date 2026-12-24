/* Tidy Nest — where things belong. Used by js/rules.js to draw an item sitting properly on its
   spot, by the shuffle helper (things only trade places where both make sense), and by
   tools/arrange.js, which fills the rooms.

   All positions are room units (400 x 524, see ROOM in js/rules.js), y counting down. */
(function (root) {
  'use strict';

  /* How each kind rests: [pose, size, turn]
     pose:  'stand' = upright on its base, with a shadow at its foot
            'lie'   = flat on the surface, so it is drawn a little squashed, as seen from above
     size:  compared to the level's item size, so a plant is bigger than a bauble
     turn:  how far (degrees) it may be turned either way */
  const KINDS = {
    candle: ['stand', 0.88, 2], cocoa: ['stand', 0.88, 5], present: ['stand', 1.06, 4], stocking: ['lie', 0.98, 50],
    gingerbreadMan: ['lie', 0.88, 40], yarn: ['stand', 0.82, 14], storybook: ['stand', 0.92, 8], bauble: ['stand', 0.76, 16],
    reindeer: ['stand', 1.12, 5], slippers: ['stand', 0.95, 7], alarmClock: ['stand', 0.92, 4], nightlight: ['stand', 1.1, 2],
    mitten: ['lie', 0.96, 45], candyCane: ['lie', 0.94, 80], snowGlobe: ['stand', 0.98, 2], teddyBear: ['stand', 1.12, 5],
    cookiePlate: ['lie', 1, 25], fairyLights: ['lie', 1, 25], scarf: ['lie', 1.04, 35], toyTrain: ['stand', 1.04, 3],
    nutcracker: ['stand', 1.12, 3], giftBag: ['stand', 1.06, 4], holly: ['lie', 0.84, 60], jingleBell: ['stand', 0.92, 10],
    rollingPin: ['lie', 1.06, 60], cookieJar: ['stand', 1, 2], cherryPie: ['stand', 1, 3], kettle: ['stand', 1.04, 3],
    whippedCream: ['stand', 0.98, 3], ovenMitt: ['lie', 0.98, 60], gingerbreadHouse: ['stand', 1.16, 2], milkJug: ['stand', 1.02, 3],
    cupcake: ['stand', 0.84, 5], whisk: ['lie', 1, 70], jamJar: ['stand', 0.94, 3], apron: ['lie', 1.06, 35],
    rubberDuck: ['stand', 0.94, 6], soap: ['stand', 0.86, 8], toothbrushCup: ['stand', 0.92, 3], towel: ['stand', 1, 6],
    bubbleBath: ['stand', 1, 2], hairbrush: ['lie', 0.98, 70], pottedPlant: ['stand', 1.14, 2], sponge: ['stand', 0.86, 10],
    handMirror: ['lie', 0.98, 70], showerCap: ['stand', 0.92, 7], perfume: ['stand', 0.92, 2], bathBomb: ['stand', 0.8, 14],
  };

  const oval = (cx, cy, rx, ry) => (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  const offTable = (x, y) => !oval(198, 326, 213, 110)(x, y);
  /* A place: box [x0, y0, x1, y1] and (optional) `inside` say where a foot may be put down.
       scale:  drawing size there; without it, things further down the room are bigger
       flat:   how squashed things lying there look (default 0.74)
       max:    how many things fit
       foam:   things sink into the bath foam there
       hooks:  points to hang things from, instead of a box
       layer:  hanging things are drawn behind everything standing in front of them
       kinds:  what belongs there, and how much it prefers this place */
  const table = (kinds) => ({ box: [12, 236, 388, 414], inside: oval(198, 325, 186, 89), max: 34, kinds });
  const floor = (top, kinds, max = 12) => ({ box: [14, 100, 386, 262], inside: (x, y) => offTable(x, y) && y > top(x), max, kinds });
  const front = (kinds, max = 12) => ({ box: [18, 476, 382, 519], max, kinds });

  const ROOMS = {
    bedroom: {
      bed: { box: [22, 72, 62, 112], scale: 0.84, flat: 0.8, max: 4, kinds: { reindeer: 4, storybook: 3, yarn: 2, stocking: 2 } },
      tree: { box: [292, 116, 378, 152], scale: 0.86, max: 5, kinds: { present: 6, bauble: 2, reindeer: 1, stocking: 1 } },
      branch: { hooks: [[346, 12], [384, 26]], scale: 0.84, layer: 8, kinds: { bauble: 5, stocking: 1 } },
      table: table({ candle: 5, cocoa: 5, nightlight: 5, alarmClock: 5, gingerbreadMan: 5, storybook: 3, bauble: 2, present: 1, yarn: 1, reindeer: 1, stocking: 1 }),
      floor: floor((x) => (x < 100 ? 166 : 112), { slippers: 5, yarn: 3, present: 2, reindeer: 2, stocking: 2, storybook: 1, bauble: 1 }),
      front: front({ slippers: 4, present: 3, yarn: 3, reindeer: 2, storybook: 2, stocking: 2, bauble: 2 }),
    },
    livingRoom: {
      sofa: { box: [24, 86, 150, 104], scale: 0.86, flat: 0.84, max: 4, kinds: { teddyBear: 5, scarf: 3, mitten: 2, cookiePlate: 1, giftBag: 1 } },
      hearth: { box: [200, 98, 326, 108], scale: 0.84, max: 4, kinds: { nutcracker: 5, jingleBell: 2, snowGlobe: 1, candyCane: 1, holly: 1 } },
      tree: { box: [340, 126, 380, 154], scale: 0.88, max: 4, kinds: { giftBag: 5, toyTrain: 3, teddyBear: 2, nutcracker: 1, jingleBell: 1 } },
      branch: { hooks: [[344, 10], [382, 22]], scale: 0.84, layer: 8, kinds: { jingleBell: 3, candyCane: 3, fairyLights: 2, holly: 1 } },
      table: table({ cookiePlate: 5, snowGlobe: 5, holly: 4, candyCane: 4, jingleBell: 3, nutcracker: 3, mitten: 2, fairyLights: 2, toyTrain: 1, giftBag: 1, scarf: 1 }),
      floor: floor((x) => (x < 180 ? 150 : 128), { toyTrain: 5, giftBag: 3, teddyBear: 3, scarf: 2, mitten: 2, fairyLights: 2, nutcracker: 1, jingleBell: 1 }),
      front: front({ toyTrain: 5, giftBag: 3, teddyBear: 3, scarf: 3, mitten: 2, fairyLights: 2, nutcracker: 1, jingleBell: 1 }),
    },
    kitchen: {
      counterLeft: { box: [26, 43, 112, 51], scale: 0.88, max: 3, kinds: { cookieJar: 5, jamJar: 5, milkJug: 3, cupcake: 1, whippedCream: 1 } },
      counterRight: { box: [290, 43, 374, 51], scale: 0.88, max: 3, kinds: { cookieJar: 5, jamJar: 5, milkJug: 3, gingerbreadHouse: 1, cherryPie: 1 } },
      stove: { box: [156, 43, 244, 48], scale: 0.88, max: 2, kinds: { kettle: 6, cherryPie: 2, whippedCream: 1 } },
      hooks: { hooks: [[172, 84], [228, 84], [41, 90]], scale: 0.9, layer: 90, kinds: { ovenMitt: 5, apron: 5, whisk: 2 } },
      table: table({ cherryPie: 5, cupcake: 5, gingerbreadHouse: 5, whippedCream: 5, rollingPin: 4, whisk: 4, milkJug: 3, cookieJar: 2, jamJar: 2, kettle: 2, ovenMitt: 1, apron: 1 }),
      floor: floor(() => 164, { apron: 3, ovenMitt: 3, rollingPin: 2, whisk: 1, cookieJar: 1, jamJar: 1, milkJug: 1, kettle: 1 }, 9),
      front: front({ apron: 3, ovenMitt: 3, rollingPin: 3, whisk: 2, cookieJar: 2, jamJar: 2, milkJug: 2, kettle: 2 }),
    },
    bathroom: {
      foam: { box: [54, 50, 208, 60], scale: 0.84, max: 4, foam: true, kinds: { rubberDuck: 6, sponge: 3, bathBomb: 3 } },
      shelf: { box: [292, 44, 380, 46], scale: 0.86, max: 3, kinds: { perfume: 4, bubbleBath: 4, pottedPlant: 4, toothbrushCup: 2 } },
      hooks: { hooks: [[299, 70], [379, 70]], scale: 0.84, layer: 70, kinds: { sponge: 4, showerCap: 3, handMirror: 2 } },
      table: table({ soap: 5, toothbrushCup: 5, perfume: 5, bubbleBath: 5, hairbrush: 4, handMirror: 4, bathBomb: 4, pottedPlant: 2, towel: 2, showerCap: 1, sponge: 1 }),
      floor: floor((x) => (x > 34 && x < 236 ? 160 : 144), { towel: 5, rubberDuck: 3, pottedPlant: 3, showerCap: 2, sponge: 2, hairbrush: 1, bathBomb: 1 }, 10),
      front: front({ towel: 5, rubberDuck: 4, pottedPlant: 3, showerCap: 3, sponge: 3, hairbrush: 1, bathBomb: 2, soap: 1, bubbleBath: 1 }),
    },
    garden: { // the two little tables in the snow are painted into the picture by tools/make-cloths.html
      benchLeft: { box: [16, 52, 134, 104], inside: oval(75, 77, 60, 27), scale: 0.84, max: 4, kinds: { cocoa: 5, snowGlobe: 4, gingerbreadHouse: 3, nutcracker: 3, toyTrain: 3, holly: 3, candyCane: 3, mitten: 2, bauble: 1, jingleBell: 1 } },
      benchRight: { box: [268, 88, 384, 140], inside: oval(327, 113, 60, 27), scale: 0.86, max: 4, kinds: { cocoa: 5, snowGlobe: 4, gingerbreadHouse: 3, nutcracker: 3, toyTrain: 3, holly: 3, candyCane: 3, mitten: 2, bauble: 1, jingleBell: 1 } },
      table: table({ cocoa: 5, gingerbreadHouse: 5, snowGlobe: 5, holly: 4, candyCane: 4, mitten: 3, nutcracker: 2, jingleBell: 2, bauble: 2, toyTrain: 1, scarf: 1 }),
      floor: floor((x) => (x < 156 ? 142 : x > 246 ? 178 : 84), { present: 5, reindeer: 4, giftBag: 4, toyTrain: 3, scarf: 2, bauble: 2, jingleBell: 2, nutcracker: 2, candyCane: 1, mitten: 1 }, 14),
      front: front({ present: 5, reindeer: 4, giftBag: 4, toyTrain: 3, scarf: 2, bauble: 2, jingleBell: 2, nutcracker: 1, candyCane: 1, mitten: 1 }),
    },
  };

  /* Kinds that pile up neatly on one of their own. */
  const STACKS = { storybook: 0.34, towel: 0.42 }; // how far up the next one sits, compared to its size

  const PLACES = { KINDS, ROOMS, STACKS };
  root.TidyPlaces = PLACES;
  if (typeof module !== 'undefined' && module.exports) module.exports = PLACES;
})(typeof window !== 'undefined' ? window : globalThis);
