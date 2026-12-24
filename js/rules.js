/* Tidy Nest — game rules (no drawing). Shared by the game and the scripts in tools/.

   Rules:
   - Items are piled in the room. An item lying under another one can't be tapped until
     everything on top of it is gone (checked against each item's painted outline; a barely
     touching sliver doesn't count). Covered items look just like the others; finding them is
     part of the game.
   - Some rooms have 3 big draped cloths. A cloth lies at a fixed spot, hides what is under it
     (a corner always peeks out), and can be pulled off once nothing lies on it. After that it
     is an item like any other, of the kind 'cloth-<room>'.
   - Everything sits where it belongs (js/places.js): jars on the counter, ducks in the bath.
   - Up to 3 orders show at the top. Tapping an item an order still needs sends it straight
     to that order. Anything else waits in the 7-slot tray. The tray never clears by itself:
     items leave it only when an order for their kind comes up, and then hop into it.
   - A filled order is swapped for a new order for a different item still in the room.
   - The room is tidy when the floor and the tray are empty. A full tray (7) ends the round,
     unless a helper (undo, put 3 back) gets her out of it.

   Every kind's count is a multiple of 3 and every order asks for 3 or 6, so the items
   always come out even. */
(function (root) {
  'use strict';
  const TRAY_SIZE = 7;
  /* Room size in room units: the part of the room's picture a phone shows between the orders and
     the tray (js/art.js maps these units onto the picture). */
  const ROOM = { w: 400, h: 524 };
  const SHAPES = root.TidyShapes || (typeof require !== 'undefined' ? require('./shapes.js') : null);
  const CLOTHS = root.TidyCloths || (typeof require !== 'undefined' ? require('./cloths.js') : null);
  const PLACES = root.TidyPlaces || (typeof require !== 'undefined' ? require('./places.js') : null);

  /* ---------- exact outlines ---------- */
  // A `look` is the picture an item is drawn with: a kind from js/shapes.js, or a cloth from
  // js/cloths.js. Every placed item has { look, cx, cy, s, rot, flat }: the centre of its square
  // picture, the square's side (room units), its turn (degrees), and how much it is squashed
  // from top to bottom after turning (1 or missing: not at all; less: it lies on a surface).
  const N = SHAPES.size; // both files use the same grid
  const lookCache = {};
  function outline(look) {
    if (!lookCache[look]) {
      const src = SHAPES.masks[look] || CLOTHS.looks[look].mask;
      const bin = typeof atob !== 'undefined' ? atob(src) : Buffer.from(src, 'base64').toString('binary');
      const mask = new Uint8Array(N * N); // 1 = painted
      const cells = []; // every second painted cell across and down, as x, y from the centre (-0.5..0.5)
      for (let k = 0; k < N * N; k++) {
        mask[k] = (bin.charCodeAt(k >> 3) >> (k & 7)) & 1;
        const gx = k % N, gy = (k - gx) / N;
        if (mask[k] && gx % 2 && gy % 2) cells.push((gx + 0.5) / N - 0.5, (gy + 0.5) / N - 0.5);
      }
      lookCache[look] = { mask, cells: new Float32Array(cells), ...ends(cells) };
    }
    return lookCache[look];
  }
  // where a picture touches the ground (`foot`, with its width) and where it would hang from (`top`)
  function ends(cells) {
    let hi = Infinity, lo = -Infinity;
    for (let k = 1; k < cells.length; k += 2) { hi = Math.min(hi, cells[k]); lo = Math.max(lo, cells[k]); }
    const span = (near) => {
      let a = Infinity, b = -Infinity;
      for (let k = 0; k < cells.length; k += 2) if (near(cells[k + 1])) { a = Math.min(a, cells[k]); b = Math.max(b, cells[k]); }
      return { x: (a + b) / 2, w: b - a };
    };
    return { foot: { ...span((y) => y > lo - 0.09), y: lo }, top: { ...span((y) => y < hi + 0.05), y: hi } };
  }
  // is the point (x, y) on the painted part of item `it`?
  function paintedAt(it, x, y) {
    const r = (-it.rot * Math.PI) / 180, c = Math.cos(r), n = Math.sin(r), dx = x - it.cx, dy = (y - it.cy) / (it.flat || 1);
    const ux = Math.floor(((dx * c - dy * n) / it.s + 0.5) * N), uy = Math.floor(((dx * n + dy * c) / it.s + 0.5) * N);
    return ux >= 0 && uy >= 0 && ux < N && uy < N && outline(it.look).mask[uy * N + ux] === 1;
  }
  // how much of `a`'s painted area (0..1) lands on the painted area of any of `others`?
  // (step 1 looks at every cell, a higher one at every step-th: rougher but faster)
  function sharedPart(a, others, step = 1) {
    const near = others.filter((b) => Math.hypot(a.cx - b.cx, a.cy - b.cy) < (a.s + b.s) * 0.72);
    if (!near.length) return 0;
    const { cells } = outline(a.look), r = (a.rot * Math.PI) / 180, c = Math.cos(r) * a.s, n = Math.sin(r) * a.s, flat = a.flat || 1;
    let hits = 0, seen = 0;
    for (let k = 0; k < cells.length; k += 2 * step, seen++) {
      const x = a.cx + cells[k] * c - cells[k + 1] * n, y = a.cy + (cells[k] * n + cells[k + 1] * c) * flat;
      if (near.some((b) => paintedAt(b, x, y))) hits++;
    }
    return hits / seen;
  }
  const paintedArea = (it) => outline(it.look).cells.length * it.s * it.s * (it.flat || 1);
  /* Two items count as overlapping when they share at least 4% of the smaller one's painted
     area. Less than that is a sliver nobody can see, and must not block a tap. */
  const MIN_OVERLAP = 0.04;
  function overlaps(a, b) {
    return paintedArea(a) < paintedArea(b) ? sharedPart(a, [b]) >= MIN_OVERLAP : sharedPart(b, [a]) >= MIN_OVERLAP;
  }
  /* An item under a cloth must still peek out: at least 15% of it is outside the cloths above it. */
  const MIN_PEEK = 0.15;
  const peeksOut = (it, cloths) => 1 - sharedPart(it, cloths.filter((c) => c.layer > it.layer)) >= MIN_PEEK;

  function rng(seed) { // mulberry32
    return function () {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rand) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  /* ---------- layout: where everything sits, and what covers what ---------- */
  /* A level lists its items as spots: [kind, place, x, y, turn, on], worked out by
     tools/arrange.js. (x, y) is where the item's foot touches the place (js/places.js), its middle
     when it lies flat, or its hook when it hangs. turn is -1..1. on: 'under' = tucked under a
     cloth, or the number of the spot it is stacked on. */
  const UNDER = 220; // table cloths are drawn just above this, everything standing on the table later
  const depth = (y) => 0.8 + 0.28 * Math.min(1, Math.max(0, (y - 100) / 400)); // nearer = bigger
  const MIN_SIZE = 46; // still easy to tap on a small phone
  function pose(level, spot) { // -> { type, look, cx, cy, s, rot, flat, layer, shadow, at, spot }
    const { type, at, x, y, turn, on } = spot, place = PLACES.ROOMS[level.room][at], [rests, big, most] = PLACES.KINDS[type];
    const s = Math.max(MIN_SIZE, level.itemSize * big * (place.scale || depth(y))), { foot, top } = outline(type);
    const it = { type, look: type, s, spot };
    if (place.hooks) return { ...it, pose: 'hang', cx: x - top.x * s, cy: y - top.y * s, rot: turn * 5, flat: 1, layer: place.layer + y / 1000 };
    if (rests === 'lie') return { ...it, pose: 'lie', cx: x, cy: y, rot: turn * most, flat: place.flat || 0.74, layer: on === 'under' ? UNDER + y / 1000 : y };
    return { ...it, pose: 'stand', cx: x - foot.x * s, cy: y - foot.y * s, rot: turn * most, flat: 1, layer: y, foot, foam: place.foam };
  }
  function layout(level) {
    const cloths = (level.cloths || []).map((look) => {
      const c = CLOTHS.looks[look];
      return { type: 'cloth-' + c.room, look, cloth: true, cx: c.x, cy: c.y, s: c.s, rot: 0, layer: c.layer };
    });
    const placed = [];
    for (const [type, at, x, y, turn, on] of level.spots) {
      const it = pose(level, { type, at, x, y, turn, on }), base = placed[on];
      if (base) { it.layer = base.layer + 0.01; it.fixed = base.fixed = true; } // a stack stays a stack
      placed.push(it);
    }
    return pile([...placed, ...cloths], shuffle(Object.keys(level.items), rng(level.seed ^ 0x5eed)));
  }
  /* Stacks placed items back to front (lower on screen = closer = on top) and works out what
     covers what: blockers[id] lie on item id, covers[id] lie under it. */
  function pile(placed, kindOrder, keepIds) { // keepIds: already stacked, only the shapes changed
    const items = keepIds ? placed : placed.slice().sort((a, b) => a.layer - b.layer).map((p, id) => ({ ...p, id }));
    const blockers = items.map((a) => items.filter((b) => b.id > a.id && overlaps(a, b)).map((b) => b.id));
    const covers = items.map((a) => items.filter((b) => blockers[b.id].includes(a.id)).map((b) => b.id));
    return { items, blockers, covers, kindOrder };
  }

  /* Which item is under a point (room units)? The top-most one whose painted outline is there. */
  function itemAt(g, x, y) {
    for (let i = g.lay.items.length - 1; i >= 0; i--) if (!g.removed[i] && paintedAt(g.lay.items[i], x, y)) return i;
    return -1;
  }

  /* ---------- game state ---------- */
  function newGame(level, lay = layout(level)) {
    return {
      level, lay,
      removed: new Uint8Array(lay.items.length),
      left: lay.items.length,
      tray: [], // item ids, same kinds side by side
      picks: [], // every item tapped so far, in order
      orders: Object.entries(level.orders).map(([type, need]) => ({ type, need, done: 0 })),
      over: null, // 'win' | 'lose'
      peak: 0,
      helpers: Object.fromEntries(Object.entries(HELPERS).map(([name, h]) => [name, h.uses])), // uses left
      history: [], // the state before each tap, for undo
    };
  }
  function clone(g) { // a copy starts with nothing to undo
    return { ...g, removed: g.removed.slice(), tray: g.tray.slice(), picks: g.picks.slice(),
      orders: g.orders.map((o) => o && { ...o }), helpers: { ...g.helpers }, history: [] };
  }
  const typeOf = (g, id) => g.lay.items[id].type;
  function isFree(g, id) {
    return !g.removed[id] && g.lay.blockers[id].every((j) => g.removed[j]);
  }
  function freeItems(g) {
    const out = [];
    for (let i = 0; i < g.removed.length; i++) if (isFree(g, i)) out.push(i);
    return out;
  }
  function onFloor(g, type) {
    let n = 0;
    for (const it of g.lay.items) if (!g.removed[it.id] && it.type === type) n++;
    return n;
  }
  const inTray = (g, type) => g.tray.filter((id) => typeOf(g, id) === type).length;

  /* Replace a finished order with one for a different item that's still around. */
  function refill(g, slot, events) {
    const finished = g.orders[slot].type;
    const active = g.orders.filter((o, i) => o && i !== slot && o.done < o.need).map((o) => o.type);
    const left = (t) => onFloor(g, t) + inTray(g, t);
    let cands = g.lay.kindOrder.filter((t) => left(t) > 0 && !active.includes(t) && t !== finished);
    if (!cands.length) cands = g.lay.kindOrder.filter((t) => left(t) > 0 && !active.includes(t));
    if (!cands.length) { g.orders[slot] = null; events.push({ e: 'newOrder', slot, order: null }); return; }
    // items already waiting in the tray get called first, then the kind with the most on
    // the floor (ties: the level's fixed kind order)
    const want = (t) => inTray(g, t) * 100 + onFloor(g, t);
    let type = cands[0];
    for (const t of cands) if (want(t) > want(type)) type = t;
    const rem = left(type);
    const need = rem >= 6 && g.lay.kindOrder.indexOf(type) % 2 === 0 ? 6 : 3;
    const pulled = g.tray.filter((id) => typeOf(g, id) === type).slice(0, need); // waiting in the tray: hop into the new order
    g.tray = g.tray.filter((id) => !pulled.includes(id));
    g.orders[slot] = { type, need, done: pulled.length };
    events.push({ e: 'newOrder', slot, order: { type, need }, pulled });
    if (pulled.length >= need) { events.push({ e: 'orderDone', slot }); refill(g, slot, events); }
  }

  /* Tap item `id`. Returns a list of events for the screen to animate (null if not allowed). */
  function tap(g, id) {
    if (g.over || !isFree(g, id)) return null;
    const type = typeOf(g, id);
    g.history.push(clone(g));
    g.picks.push(id);
    g.removed[id] = 1;
    g.left--;
    const events = [];
    const slot = g.orders.findIndex((o) => o && o.type === type && o.done < o.need);
    if (slot >= 0) {
      const o = g.orders[slot];
      o.done++;
      events.push({ e: 'toOrder', id, slot, done: o.done });
      if (o.done >= o.need) { events.push({ e: 'orderDone', slot }); refill(g, slot, events); }
    } else {
      let at = g.tray.length;
      for (let i = g.tray.length - 1; i >= 0; i--) if (typeOf(g, g.tray[i]) === type) { at = i + 1; break; }
      g.tray.splice(at, 0, id);
      g.peak = Math.max(g.peak, g.tray.length);
      events.push({ e: 'toTray', id, index: at });
      if (g.tray.length >= TRAY_SIZE) {
        g.over = 'lose';
        events.push({ e: 'lose' });
        return events;
      }
    }
    if (g.left === 0) { // floor empty: by now every tray item has been called into an order
      g.over = g.tray.length ? 'lose' : 'win';
      events.push({ e: g.over });
    }
    return events;
  }

  /* ---------- helpers ---------- */
  /* Each helper has a number of uses per room, and run(g), which changes g or returns false
     when it can't do anything (and then it costs nothing). */
  const HELPERS = {
    undo: { uses: 3, run: undo },
    shuffle: { uses: 2, run: shuffleRoom },
    putBack: { uses: 2, run: putBack },
  };
  function help(g, name) {
    if (g.over === 'win' || !g.helpers[name] || !HELPERS[name].run(g)) return false;
    g.helpers[name]--;
    return true;
  }

  /* Back to just before the last tap. */
  function undo(g) {
    if (!g.history.length) return false;
    const { history, helpers } = g;
    Object.assign(g, history.pop(), { history, helpers });
    return true;
  }

  /* The last 3 items picked that still wait in the tray go back to their old spots. */
  function putBack(g) {
    const back = g.picks.filter((id) => g.tray.includes(id)).slice(-3);
    if (!back.length) return false;
    for (const id of back) g.removed[id] = 0;
    g.left += back.length;
    g.tray = g.tray.filter((id) => !back.includes(id));
    g.picks = g.picks.filter((id) => !back.includes(id));
    g.over = null;
    g.history = [];
    return true;
  }

  /* The items on the floor (not the cloths) trade places, but only where both make sense: a kettle
     never ends up in the bath. Several mixes are tried, each one is played out by the simulated careful player, and the one it wins most often is kept. */
  const MIXES = 10, MAX_MIXES = 60, RUNS = 10;
  function shuffleRoom(g) {
    if (g.over) return false;
    const players = root.TidyPlayers || require('./players.js'); // loaded after this file
    const rand = rng(g.level.seed * 31 + g.picks.length * 7 + g.helpers.shuffle);
    let best = null, bestWins = 0; // a mix nobody can win is never kept
    for (let k = 0; k < MAX_MIXES && (k < MIXES || !best); k++) {
      const lay = mix(g, rand);
      if (!lay) continue;
      const wins = players.wins({ ...g, lay }, RUNS, k + 1);
      if (wins > bestWins) { best = lay; bestWins = wins; }
    }
    if (!best) return false;
    g.lay = best;
    g.history = [];
    return true;
  }
  function mix(g, rand) {
    const items = g.lay.items.slice(), room = PLACES.ROOMS[g.level.room];
    const cloths = items.filter((it) => it.cloth && (!g.removed[it.id] || g.tray.includes(it.id)));
    const spots = items.filter((it) => it.spot && !it.fixed && !g.removed[it.id]).map((it) => it.id);
    const put = (id, type) => { // the item that `type` would be at this spot, or null if it doesn't belong there
      const { spot } = items[id];
      if (!room[spot.at].kinds[type] || (spot.on === 'under' && PLACES.KINDS[type][0] !== 'lie')) return null;
      const it = { ...pose(g.level, { ...spot, type }), id };
      return peeksOut(it, cloths) ? it : null;
    };
    let trades = 0;
    for (let k = 0; k < spots.length * 6; k++) {
      const i = spots[Math.floor(rand() * spots.length)], j = spots[Math.floor(rand() * spots.length)];
      if (items[i].type === items[j].type) continue;
      const a = put(i, items[j].type), b = a && put(j, items[i].type);
      if (b) { items[i] = a; items[j] = b; trades++; }
    }
    return trades ? pile(items, g.lay.kindOrder, true) : null;
  }

  /* ---------- solver: is there a way to clear the room? ---------- */
  function solve(level, lay = layout(level), budget = 400000) {
    const seen = new Set();
    let nodes = 0;
    const key = (g) => g.removed.join('') + '|' + g.tray.map((id) => typeOf(g, id)).join(',') + '|' + g.orders.map((o) => o ? `${o.type}${o.done}/${o.need}` : '-').join(',');
    function score(g, id) {
      const t = typeOf(g, id);
      if (g.orders.some((o) => o && o.type === t && o.done < o.need)) return 1000;
      const unblocks = g.lay.covers[id].filter((i) => !g.removed[i]).length;
      return unblocks * 10 + (inTray(g, t) ? 5 : 0) - g.tray.length;
    }
    function dfs(g, path) {
      if (++nodes > budget) return null;
      if (g.over === 'win') return path;
      if (g.over) return null;
      const k = key(g);
      if (seen.has(k)) return null;
      seen.add(k);
      const moves = freeItems(g).map((id) => [id, score(g, id)]).sort((a, b) => b[1] - a[1]);
      const tried = new Set();
      for (const [id] of moves) {
        const t = typeOf(g, id);
        // two free items of the same kind with the same cover are interchangeable
        const sig = t + ':' + g.lay.covers[id].filter((i) => !g.removed[i]).join('.');
        if (tried.has(sig)) continue;
        tried.add(sig);
        const h = clone(g);
        tap(h, id);
        const res = dfs(h, path.concat(id));
        if (res) return res;
      }
      return null;
    }
    const path = dfs(newGame(level, lay), []);
    return { solvable: !!path, path, nodes, exhausted: nodes > budget };
  }

  const api = { TRAY_SIZE, ROOM, peeksOut, sharedPart, pose, itemAt, rng, shuffle, layout, pile, newGame, clone, isFree, freeItems, tap, help, solve };
  root.TidyRules = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
