#!/usr/bin/env node
/* Builds every level and writes js/stages.js.  Usage: node tools/generate-levels.js
   Each level in PLAN below gets more items, more kinds and more overlap than the one before.
   For each level the script tries many seeds and keeps the one whose difficulty lands
   closest to a smooth target curve. A level is only kept if it is proven clearable: the
   solver finds a way through, or a simulated winning game replays to a clear room. */
const fs = require('fs');
const path = require('path');
const R = require('../js/rules.js');
const P = require('./players.js');

// 12 kinds of its own per room. Each level picks some of its room's kinds (a different mix
// each time the room comes back), so rooms never borrow items from each other.
const BEDROOM = ['candle', 'cocoa', 'present', 'stocking', 'gingerbreadMan', 'yarn', 'storybook', 'bauble', 'reindeer', 'slippers', 'alarmClock', 'nightlight'];
const LIVING = ['mitten', 'candyCane', 'snowGlobe', 'teddyBear', 'cookiePlate', 'fairyLights', 'scarf', 'toyTrain', 'nutcracker', 'giftBag', 'holly', 'jingleBell'];
const KITCHEN = ['rollingPin', 'cookieJar', 'cherryPie', 'kettle', 'whippedCream', 'ovenMitt', 'gingerbreadHouse', 'milkJug', 'cupcake', 'whisk', 'jamJar', 'apron'];
const BATH = ['rubberDuck', 'soap', 'toothbrushCup', 'towel', 'bubbleBath', 'hairbrush', 'pottedPlant', 'sponge', 'handMirror', 'showerCap', 'perfume', 'bathBomb'];
const POOLS = { bedroom: BEDROOM, livingRoom: LIVING, kitchen: KITCHEN, bathroom: BATH };

// Win rates we aim for, by level: a careful player (tools/players.js) and one who taps at random.
// Careful play should stay winnable all the way; careless tapping should fade out gradually.
const TARGET = { 1: 100, 2: 97, 3: 93, 4: 89, 5: 85, 6: 81, 7: 77, 8: 73, 9: 69, 10: 65 };
const CARELESS_TARGET = { 1: 34, 2: 26, 3: 19, 4: 13, 5: 9, 6: 6, 7: 4, 8: 2, 9: 1, 10: 0 };

// The play area is the same size in every room, so "messier" means more, slightly smaller
// items, more kinds to juggle in the tray, and more of them stacked on top of each other.
const PLAN = [
  { id: 1, name: 'Snowy Bedroom', room: 'bedroom', kinds: 8, total: 30, itemSize: 70, spread: 1.0 },
  { id: 2, name: 'Christmas Living Room', room: 'livingRoom', kinds: 8, total: 33, itemSize: 72, spread: 1.0 },
  { id: 3, name: 'Cozy Christmas Kitchen', room: 'kitchen', kinds: 9, total: 36, itemSize: 72, spread: 1.0 },
  { id: 4, name: 'Bubble Bathroom', room: 'bathroom', kinds: 9, total: 36, itemSize: 71, spread: 1.0 },
  { id: 5, name: 'Present Wrapping Mess', room: 'bedroom', kinds: 10, total: 39, itemSize: 70, spread: 1.0 },
  { id: 6, name: 'Fireside Pileup', room: 'livingRoom', kinds: 10, total: 39, itemSize: 70, spread: 1.0 },
  { id: 7, name: 'Baking Day Chaos', room: 'kitchen', kinds: 11, total: 42, itemSize: 68, spread: 1.0 },
  { id: 8, name: 'Bath Time Bubbles', room: 'bathroom', kinds: 11, total: 42, itemSize: 67, spread: 1.0 },
  { id: 9, name: 'Pillow Fort Pileup', room: 'bedroom', kinds: 12, total: 45, itemSize: 65, spread: 1.0 },
  { id: 10, name: 'Christmas Eve Clutter', room: 'livingRoom', kinds: 12, total: 48, itemSize: 64, spread: 1.0 },
];
const SEEDS_PER_LEVEL = 70;
const RUNS = 300;

function shuffle(arr, rand) {
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
}

/* Which kinds, how many of each, and the first three orders, for one seed. */
function compose(plan, seed) {
  const rand = R.rng(seed * 7919 + plan.id);
  const kinds = shuffle(POOLS[plan.room].slice(), rand).slice(0, plan.kinds);
  const items = Object.fromEntries(kinds.map((k) => [k, 3]));
  let extra = (plan.total - kinds.length * 3) / 3;
  const order = shuffle(kinds.slice(), rand);
  for (let i = 0; extra > 0; i++, extra--) items[order[i % order.length]] += 3;
  const orders = Object.fromEntries(shuffle(kinds.slice(), rand).slice(0, 3).map((k) => [k, 3]));
  return { id: plan.id, name: plan.name, room: plan.room, seed, itemSize: plan.itemSize, spread: plan.spread, orders, items };
}

function measure(level) {
  const lay = R.layout(level);
  const careful = P.winRate(level, lay, P.careful, RUNS);
  const careless = P.winRate(level, lay, P.careless, RUNS);
  let proof = null;
  const sol = R.solve(level, lay, 60000);
  if (sol.solvable && P.replayWins(level, lay, sol.path)) proof = 'solver';
  else if (careful.winPath && P.replayWins(level, lay, careful.winPath)) proof = 'replayed win';
  return {
    careful: careful.rate, careless: careless.rate, proof,
    covered: lay.blockers.filter((b) => b.length).length, layers: P.layers(lay), items: lay.items.length,
  };
}

const chosen = [];
let prev = { careful: 100, careless: 100, kinds: 0, items: 0, covered: 0 }; // nothing before level 1
for (const plan of PLAN) {
  const target = TARGET[plan.id];
  let best = null;
  // small variations on the plan (never fewer kinds than planned, nor fewer items than the level before)
  const variants = [plan];
  if (plan.total - 3 >= prev.items) variants.push({ ...plan, total: plan.total - 3 });
  variants.push({ ...plan, itemSize: plan.itemSize + 2 }, { ...plan, itemSize: plan.itemSize - 2 });
  for (const v of variants) for (let s = 1; s <= SEEDS_PER_LEVEL; s++) {
    const level = compose(v, plan.id * 1000 + s + variants.indexOf(v) * 100);
    const m = measure(level);
    if (!m.proof) continue;
    // close to both targets; always a bit harder than the level before, never a big jump
    let score = Math.abs(m.careful - target) + 1.5 * Math.abs(m.careless - CARELESS_TARGET[plan.id]);
    if (m.careful >= prev.careful && prev.careful < 100) score += 50;
    if (prev.careful - m.careful > 6) score += 8 * (prev.careful - m.careful - 6);
    if (m.careless > prev.careless) score += 10 + (m.careless - prev.careless);
    if (m.covered < prev.covered) score += 6 * (prev.covered - m.covered);
    if (!best || score < best.score) best = { level, m, score, kinds: v.kinds };
  }
  if (!best) throw new Error(`No clearable layout found for level ${plan.id}`);
  chosen.push(best);
  prev = { ...best.m, kinds: Object.keys(best.level.items).length };
  console.log(`Level ${plan.id} "${plan.name}": seed ${best.level.seed} | ${best.m.items} items, ${Object.keys(best.level.items).length} kinds,` +
    ` ${best.m.covered} covered, ${best.m.layers} layers | careful ${best.m.careful}% (target ${target}%), careless ${best.m.careless}% (target ${CARELESS_TARGET[plan.id]}%) | proof: ${best.m.proof}`);
}

const out = `/* Tidy Nest — levels 2 and up. GENERATED by tools/generate-levels.js: change the plan there
   and rerun it rather than editing this file. Every level here was proven clearable. */
(function (root) {
  const STAGES = ${JSON.stringify(chosen.map((c) => c.level), null, 2).replace(/\n/g, '\n  ')};
  root.TidyStages = STAGES;
  if (typeof module !== 'undefined' && module.exports) module.exports = STAGES;
})(typeof window !== 'undefined' ? window : globalThis);
`;
fs.writeFileSync(path.join(__dirname, '../js/stages.js'), out);
console.log('Wrote js/stages.js');
