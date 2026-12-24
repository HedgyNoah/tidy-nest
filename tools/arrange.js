/* Fills a room the way a real one gets messy: every item goes to a place where it belongs
   (js/places.js), stands or lies on it without cutting through its neighbours, and stays
   partly in sight. arrange(level, seed) returns level.spots (see pose() in js/rules.js), or null
   if this mix of items doesn't fit well. */
const R = require('../js/rules.js');
const { KINDS, ROOMS, STACKS } = require('../js/places.js');
const CLOTHS = require('../js/cloths.js');

const TRIES = 60, GOOD = 7; // spots looked at per item: stop early after this many good ones
const MIN_SEEN = 0.42; // every item keeps at least this much of itself in sight
const STEP = 7; // measure overlaps on every 7th cell

/* The patch of surface an item takes up: [half width, half depth]. */
const print = (it) => (it.pose === 'lie' ? [0.36 * it.s, 0.34 * it.s * it.flat] : [Math.max(0.3, it.foot.w / 2) * it.s, 0.13 * it.s]);
const spotY = (it) => (it.pose === 'lie' ? it.cy : it.layer);

function arrange(level, seed) {
  const rand = R.rng(seed * 104729 + 7), room = ROOMS[level.room];
  const cloths = (level.cloths || []).map((look) => {
    const c = CLOTHS.looks[look];
    return { look, cloth: true, cx: c.x, cy: c.y, s: c.s, rot: 0, layer: c.layer };
  });
  const count = {}, placed = [], spots = [];
  const types = Object.entries(level.items).flatMap(([t, n]) => (KINDS[t] ? Array(n).fill(t) : []));
  // the furniture has few places, so what mostly belongs there chooses first
  const choosy = (t) => Math.max(...Object.entries(room).map(([id, p]) => (id === 'table' || id === 'floor' || id === 'front' ? 0 : p.kinds[t] || 0)));
  R.shuffle(types, rand).sort((a, b) => choosy(b) - choosy(a));

  const near = (a, b) => Math.hypot(a.cx - b.cx, a.cy - b.cy) < (a.s + b.s) * 0.72;
  const seenPart = (it, others) => 1 - R.sharedPart(it, others.filter((o) => o.layer > it.layer && near(o, it)), STEP);
  /* 0 = apart, 1 = in the same spot: do two things stand in each other? */
  const clash = (a, b) => {
    if (a.pose === 'hang' || b.pose === 'hang') return 0;
    const [aw, ad] = print(a), [bw, bd] = print(b), soft = a.pose === 'lie' && b.pose === 'lie' ? 0.62 : 1;
    return Math.max(0, 1 - Math.hypot((a.cx - b.cx) / ((aw + bw) * soft), (spotY(a) - spotY(b)) / ((ad + bd) * soft)));
  };

  for (const type of types) {
    const homes = Object.entries(room).filter(([id, p]) => p.kinds[type] && (count[id] || 0) < (p.hooks ? p.hooks.length : p.max));
    const total = homes.reduce((n, [, p]) => n + p.kinds[type], 0);
    let best = null, good = 0;
    for (let k = 0; k < TRIES && good < GOOD && homes.length; k++) {
      let pick = rand() * total, h = 0;
      while ((pick -= homes[h][1].kinds[type]) > 0 && h < homes.length - 1) h++;
      const [at, place] = homes[h], turn = +(rand() * 2 - 1).toFixed(2);
      let x, y, on, lift = null;
      const base = STACKS[type] && !place.hooks && rand() < 0.5 ? placed.findIndex((p) => p.type === type && !p.loaded && p.spot.at === at && p.pose === 'stand') : -1;
      if (place.hooks) {
        const free = place.hooks.filter((q) => !placed.some((p) => p.pose === 'hang' && p.spot.x === q[0] && p.spot.y === q[1]));
        [x, y] = free[Math.floor(rand() * free.length)];
      } else if (base >= 0) {
        lift = placed[base];
        x = lift.spot.x + (rand() * 8 - 4); y = lift.spot.y - lift.s * STACKS[type]; on = base;
      } else {
        const [x0, y0, x1, y1] = place.box;
        x = x0 + rand() * (x1 - x0); y = y0 + rand() * (y1 - y0);
        if (place.inside && !place.inside(x, y)) continue;
        if (at === 'table' && cloths.length && KINDS[type][0] === 'lie' && rand() < 0.45) on = 'under';
      }
      x = +x.toFixed(1); y = +y.toFixed(1);
      const it = R.pose(level, { type, at, x, y, turn, on });
      if (lift) it.layer = lift.layer + 0.01;
      if (it.cx < it.s * 0.4 || it.cx > R.ROOM.w - it.s * 0.4 || it.cy + it.s * 0.5 * it.flat > R.ROOM.h + 4) continue;
      const hidden = 1 - seenPart(it, cloths);
      if (on === 'under' ? hidden < 0.25 || hidden > 0.65 : hidden > 0.5) continue;
      let bump = 0, room1 = 1;
      for (const p of placed) {
        if (p === lift) continue;
        if ((p.spot.on === 'under') !== (on === 'under')) continue; // a cloth lies between them
        bump = Math.max(bump, clash(it, p));
        room1 = Math.min(room1, Math.hypot(it.cx - p.cx, (spotY(it) - spotY(p)) * 1.6) / (it.s + p.s));
      }
      if (bump > 0.12) continue;
      const all = [...placed, ...cloths], seen = seenPart(it, all);
      if (seen < MIN_SEEN) continue;
      let worst = seen;
      for (const p of placed) if (p.layer < it.layer && near(p, it)) worst = Math.min(worst, p === lift || p.loaded ? 1 : seenPart(p, [...all, it]));
      if (worst < MIN_SEEN) continue;
      good++;
      const score = room1 + 0.35 * worst - 2 * bump + (lift ? 0.5 : 0) + rand() * 0.15;
      if (!best || score > best.score) best = { score, it, spot: [type, at, x, y, turn, on], at, lift };
    }
    if (!best) return null;
    if (best.lift) best.lift.loaded = true;
    if (best.spot[5] === undefined) best.spot.pop();
    count[best.at] = (count[best.at] || 0) + 1;
    placed.push(best.it); spots.push(best.spot);
  }
  return spots;
}
module.exports = { arrange };
