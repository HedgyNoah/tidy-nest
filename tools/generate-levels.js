#!/usr/bin/env node
/* Builds every level and writes js/stages.js.  Usage: node tools/generate-levels.js
   Each level in PLAN has its own difficulty target, so levels are made independently, on all
   processor cores. For each one the script tries many seeds and keeps the layout whose
   difficulty lands closest to the target. A level is only kept if it is proven clearable: the
   solver finds a way through, or a simulated winning game replays to a clear room. */
const fs = require('fs');
const path = require('path');
const { run, serve, isMainThread } = require('./parallel.js');
const R = require('../js/rules.js');
const P = require('../js/players.js');
const CLOTHS = require('../js/cloths.js');
const { arrange } = require('./arrange.js');

// The kinds each room can hold. Each level picks some of them (a different mix each time the
// room comes back). Indoor rooms never share kinds; the garden borrows the outdoor-ish ones.
const POOLS = {
  bedroom: ['candle', 'cocoa', 'present', 'stocking', 'gingerbreadMan', 'yarn', 'storybook', 'bauble', 'reindeer', 'slippers', 'alarmClock', 'nightlight'],
  livingRoom: ['mitten', 'candyCane', 'snowGlobe', 'teddyBear', 'cookiePlate', 'fairyLights', 'scarf', 'toyTrain', 'nutcracker', 'giftBag', 'holly', 'jingleBell'],
  kitchen: ['rollingPin', 'cookieJar', 'cherryPie', 'kettle', 'whippedCream', 'ovenMitt', 'gingerbreadHouse', 'milkJug', 'cupcake', 'whisk', 'jamJar', 'apron'],
  bathroom: ['rubberDuck', 'soap', 'toothbrushCup', 'towel', 'bubbleBath', 'hairbrush', 'pottedPlant', 'sponge', 'handMirror', 'showerCap', 'perfume', 'bathBomb'],
  garden: ['present', 'candyCane', 'snowGlobe', 'scarf', 'mitten', 'reindeer', 'bauble', 'cocoa', 'jingleBell', 'holly', 'giftBag', 'toyTrain', 'gingerbreadHouse', 'nutcracker'],
};

/* target: how often a careful player who uses no helpers should win (js/players.js), in %.
   total:  all items in the room, the 3 cloths included. kinds: not counting the cloth.
   must: kinds the room's name promises. Rooms 6, 11 and 16 are breathers. */
const PLAN = [
  { id: 1, name: 'Snowy Bedroom', room: 'bedroom', target: 100, kinds: 8, total: 30, itemSize: 70 },
  { id: 2, name: 'Christmas Living Room', room: 'livingRoom', target: 99, kinds: 8, total: 33, itemSize: 71 },
  { id: 3, name: 'Cozy Christmas Kitchen', room: 'kitchen', target: 98, kinds: 8, total: 36, itemSize: 70, cloths: true, clothOrder: true },
  { id: 4, name: 'Bubble Bathroom', room: 'bathroom', target: 95, kinds: 9, total: 39, itemSize: 69, cloths: true, must: ['bubbleBath', 'rubberDuck'] },
  { id: 5, name: 'Snowy Garden Party', room: 'garden', target: 92, kinds: 9, total: 39, itemSize: 69, cloths: true, must: ['cocoa', 'gingerbreadHouse'] },
  { id: 6, name: 'Present Wrapping Mess', room: 'bedroom', target: 97, kinds: 9, total: 36, itemSize: 70, must: ['present'] },
  { id: 7, name: 'Fireside Pileup', room: 'livingRoom', target: 90, kinds: 10, total: 42, itemSize: 67, cloths: true, must: ['nutcracker', 'giftBag'] },
  { id: 8, name: 'Baking Day Chaos', room: 'kitchen', target: 87, kinds: 10, total: 42, itemSize: 67, cloths: true, must: ['rollingPin', 'whisk', 'whippedCream'] },
  { id: 9, name: 'Bath Time Bubbles', room: 'bathroom', target: 85, kinds: 10, total: 45, itemSize: 66, cloths: true, must: ['bubbleBath', 'rubberDuck'] },
  { id: 10, name: 'Snowball Picnic', room: 'garden', target: 82, kinds: 11, total: 45, itemSize: 65, cloths: true, must: ['cocoa', 'gingerbreadHouse', 'mitten'] },
  { id: 11, name: 'Pyjama Morning', room: 'bedroom', target: 94, kinds: 10, total: 39, itemSize: 68, cloths: true, must: ['slippers', 'cocoa'] },
  { id: 12, name: 'Trim the Tree', room: 'livingRoom', target: 82, kinds: 11, total: 45, itemSize: 65, cloths: true, must: ['fairyLights', 'jingleBell', 'candyCane'] },
  { id: 13, name: 'Cookie Swap Spill', room: 'kitchen', target: 80, kinds: 11, total: 48, itemSize: 64, cloths: true, must: ['cookieJar', 'cupcake'] },
  { id: 14, name: 'Spa Night Splash', room: 'bathroom', target: 78, kinds: 11, total: 48, itemSize: 64, cloths: true, must: ['perfume', 'towel', 'soap'] },
  { id: 15, name: 'Lantern Light Garden', room: 'garden', target: 76, kinds: 12, total: 51, itemSize: 63, cloths: true },
  { id: 16, name: 'Pillow Fort Pileup', room: 'bedroom', target: 90, kinds: 11, total: 42, itemSize: 67, must: ['reindeer', 'storybook'] },
  { id: 17, name: 'Carol Night Cosy-Up', room: 'livingRoom', target: 76, kinds: 12, total: 51, itemSize: 63, cloths: true, must: ['jingleBell', 'cookiePlate'] },
  { id: 18, name: 'Pudding Panic', room: 'kitchen', target: 74, kinds: 12, total: 54, itemSize: 62, cloths: true, must: ['cherryPie', 'whippedCream'] },
  { id: 19, name: 'Frosty Bubble Bath', room: 'bathroom', target: 72, kinds: 12, total: 54, itemSize: 62, cloths: true },
  { id: 20, name: 'Christmas Eve Clutter', room: 'garden', target: 70, kinds: 12, total: 57, itemSize: 61, cloths: true, must: ['present', 'cocoa'] },
];
const SEEDS_PER_LEVEL = 280, SEEDS_PER_TASK = 20;
const MIN_CAREFUL = 67; // tools/check-levels.js fails a level under 65

/* Which kinds, how many of each, and the first three orders, for one seed. */
function compose(plan, seed) {
  const rand = R.rng(seed * 7919 + plan.id);
  const must = plan.must || [];
  const kinds = [...must, ...R.shuffle(POOLS[plan.room].filter((k) => !must.includes(k)), rand)].slice(0, plan.kinds);
  const items = Object.fromEntries(kinds.map((k) => [k, 3]));
  const cloth = 'cloth-' + plan.room;
  let extra = (plan.total - kinds.length * 3) / 3 - (plan.cloths ? 1 : 0);
  const order = R.shuffle(kinds.slice(), rand);
  for (let i = 0; extra > 0; i++, extra--) items[order[i % order.length]] += 3;
  const first = R.shuffle(kinds.slice(), rand).slice(0, 3);
  if (plan.clothOrder) first[2] = cloth; // the room that introduces cloths asks for them right away
  const level = { id: plan.id, name: plan.name, room: plan.room, seed, itemSize: plan.itemSize, orders: Object.fromEntries(first.map((k) => [k, 3])), items };
  if (plan.cloths) {
    level.cloths = Object.keys(CLOTHS.looks).filter((look) => CLOTHS.looks[look].room === plan.room);
    items[cloth] = 3;
  }
  level.spots = arrange(level, seed);
  return level;
}

/* Tries some seeds of one level; returns the few best candidates. */
function search({ plan, from, count, runs }) {
  const found = [];
  for (let seed = from; seed < from + count; seed++) {
    const level = compose(plan, seed);
    if (!level.spots) continue; // these items don't fit nicely
    const lay = R.layout(level);
    const cloths = lay.items.filter((it) => it.cloth);
    const over = cloths.filter((c) => lay.covers[c.id].some((i) => !lay.items[i].cloth)); // hides something
    const under = cloths.filter((c) => lay.blockers[c.id].some((i) => !lay.items[i].cloth)); // has something on it
    if (plan.cloths && (!over.length || !under.length)) continue;
    // a quick look first: most layouts are far too easy or too hard
    if (runs < 1000 && Math.abs(P.winRate(level, lay, P.careful, 30, 5).rate - plan.target) > 17) continue;
    const careful = P.winRate(level, lay, P.careful, runs);
    if (careful.rate < MIN_CAREFUL) continue;
    const sol = R.solve(level, lay, 20000);
    const proven = (sol.solvable && P.replayWins(level, lay, sol.path)) || (careful.winPath && P.replayWins(level, lay, careful.winPath));
    if (!proven) continue;
    const careless = P.winRate(level, lay, P.careless, runs).rate;
    // close to the target; then forgiving to careless taps, and cloths that take part in the pile
    const score = Math.abs(careful.rate - plan.target) - 0.15 * Math.min(careless, 40) - 1.2 * (over.length + under.length);
    found.push({ plan, level, score, careful: careful.rate, careless });
  }
  return found.sort((a, b) => a.score - b.score).slice(0, 5);
}

async function main() {
  const tasks = [];
  for (const plan of PLAN) for (let k = 0; k < SEEDS_PER_LEVEL; k += SEEDS_PER_TASK) {
    tasks.push({ plan, from: plan.id * 1000 + k, count: SEEDS_PER_TASK, runs: 150 });
  }
  const found = (await run(__filename, tasks)).flat().sort((a, b) => a.score - b.score);
  // a lucky measurement can look better than it is: measure the best few again, more precisely
  const finals = PLAN.flatMap((plan) => found.filter((f) => f.plan.id === plan.id).slice(0, 6)
    .map((f) => ({ plan, from: f.level.seed, count: 1, runs: 1200 })));
  const best = (await run(__filename, finals)).flat().sort((a, b) => a.score - b.score);
  const chosen = PLAN.map((plan) => {
    const pick = best.find((f) => f.plan.id === plan.id);
    if (!pick) throw new Error(`No good layout found for level ${plan.id}: give it fewer or smaller items`);
    console.log(`Level ${plan.id} "${plan.name}": seed ${pick.level.seed} | careful ${pick.careful}% (target ${plan.target}%), careless ${pick.careless}%`);
    return pick.level;
  });
  const out = `/* Tidy Nest — every level. GENERATED by tools/generate-levels.js: change the plan there
   and rerun it rather than editing this file. Every level here was proven clearable. */
(function (root) {
  const STAGES = ${JSON.stringify(chosen, null, 2).replace(/\[\s+([^[\]]*?)\s+\]/g, (_, list) => `[${list.replace(/\s+/g, ' ')}]`).replace(/\n/g, '\n  ')};
  root.TidyStages = STAGES;
  if (typeof module !== 'undefined' && module.exports) module.exports = STAGES;
})(typeof window !== 'undefined' ? window : globalThis);
`;
  fs.writeFileSync(path.join(__dirname, '../js/stages.js'), out);
  console.log('Wrote js/stages.js');
}

module.exports = { PLAN, compose };
if (require.main === module && isMainThread) main(); else if (!isMainThread) serve(search);
