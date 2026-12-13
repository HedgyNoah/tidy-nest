/* Tidy Nest — game rules (no drawing). Shared by the game and tools/check-levels.js.

   Rules:
   - Items are piled in the room. An item with ANY part under another item can't be tapped
     until everything on top of it is gone (checked against each item's painted outline).
     Covered items look just like the others; finding them is part of the game.
   - Up to 3 orders show at the top. Tapping an item an order still needs sends it straight
     to that order. Anything else waits in the 7-slot tray. The tray never clears by itself:
     items leave it only when an order for their kind comes up, and then hop into it.
   - A filled order is swapped for a new order for a different item still in the room.
   - The room is tidy when the floor and the tray are empty. A full tray (7) ends the round.

   Every kind's count is a multiple of 3 and every order asks for 3 or 6, so the items
   always come out even. */
(function (root) {
  'use strict';
  const TRAY_SIZE = 7;
  /* Room size in room units. Every room is a picture, and items are scattered over the whole
     part of it a phone shows between the orders and the tray (js/art.js maps these units onto
     the picture). */
  const ROOM = { w: 400, h: 493 };
  const roomGeo = () => ROOM;
  const SHAPES = root.TidyShapes || (typeof require !== 'undefined' ? require('./shapes.js') : null);

  /* ---------- exact outlines ---------- */
  const maskCache = {};
  function mask(type) { // Uint8Array of 0/1, size N*N
    if (!maskCache[type]) {
      const N = SHAPES.size, bin = typeof atob !== 'undefined' ? atob(SHAPES.masks[type]) : Buffer.from(SHAPES.masks[type], 'base64').toString('binary');
      const m = new Uint8Array(N * N);
      for (let k = 0; k < N * N; k++) m[k] = (bin.charCodeAt(k >> 3) >> (k & 7)) & 1;
      maskCache[type] = m;
    }
    return maskCache[type];
  }
  // does any painted cell of `a` land on a painted cell of `b`? (positions in room units)
  function paintedOverlap(a, b) {
    const N = SHAPES.size, ma = mask(a.type), mb = mask(b.type);
    const ra = (a.rot * Math.PI) / 180, rb = (-b.rot * Math.PI) / 180;
    const ca = Math.cos(ra), sa = Math.sin(ra), cb = Math.cos(rb), sb = Math.sin(rb);
    for (let gy = 0; gy < N; gy++) for (let gx = 0; gx < N; gx++) {
      if (!ma[gy * N + gx]) continue;
      const lx = ((gx + 0.5) / N - 0.5) * a.s, ly = ((gy + 0.5) / N - 0.5) * a.s;
      const px = a.cx + lx * ca - ly * sa - b.cx, py = a.cy + lx * sa + ly * ca - b.cy;
      const ux = Math.floor(((px * cb - py * sb) / b.s + 0.5) * N);
      const uy = Math.floor(((px * sb + py * cb) / b.s + 0.5) * N);
      if (ux >= 0 && uy >= 0 && ux < N && uy < N && mb[uy * N + ux]) return true;
    }
    return false;
  }
  function overlaps(a, b) {
    if (Math.hypot(a.cx - b.cx, a.cy - b.cy) > (a.s + b.s) * 0.72) return false; // too far apart to touch
    return paintedOverlap(a, b) || paintedOverlap(b, a);
  }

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
  function layout(level, seed = level.seed) {
    const rand = rng(seed);
    const types = [];
    for (const [type, count] of Object.entries(level.items)) for (let i = 0; i < count; i++) types.push(type);
    shuffle(types, rand);
    const size = level.itemSize;
    const spread = level.spread || 1; // < 1 packs items closer = more overlap
    const pts = [];
    const geo = roomGeo(level.room);
    const sample = () => ({ // anywhere in the room, with the whole picture inside it
      x: size * 0.45 + rand() * (geo.w - size * 0.9),
      y: size * 0.6 + rand() * (geo.h - size * 0.98),
    });
    for (const type of types) { // best-candidate sampling: spread out but still overlapping
      let best = null, bestD = -1;
      const tries = Math.max(2, Math.round(14 * spread));
      for (let k = 0; k < tries; k++) {
        const c = sample();
        let d = Infinity;
        for (const p of pts) d = Math.min(d, Math.hypot(p.x - c.x, (p.y - c.y) * 1.3));
        if (d > bestD) { bestD = d; best = c; }
      }
      pts.push({ ...best, type, rot: (rand() * 2 - 1) * 18, scale: 0.9 + rand() * 0.22 });
    }
    // draw back-to-front: lower on screen = closer = on top
    const items = pts.sort((a, b) => a.y - b.y).map((p, id) => {
      const s = size * p.scale;
      return { ...p, id, s, cx: p.x, cy: p.y - 0.12 * s }; // (cx, cy): centre the picture turns around
    });
    // j covers i when j is drawn above i and their painted outlines touch at all
    const blockers = items.map((a) => items.filter((b) => b.id > a.id && overlaps(a, b)).map((b) => b.id));
    const kindOrder = shuffle(Object.keys(level.items), rng(seed ^ 0x5eed));
    return { items, blockers, kindOrder };
  }

  /* Which item is under a point (room units)? The top-most one whose painted outline is there. */
  function itemAt(g, x, y) {
    const N = SHAPES.size;
    for (let i = g.lay.items.length - 1; i >= 0; i--) {
      if (g.removed[i]) continue;
      const it = g.lay.items[i], r = (-it.rot * Math.PI) / 180, dx = x - it.cx, dy = y - it.cy;
      const ux = Math.floor(((dx * Math.cos(r) - dy * Math.sin(r)) / it.s + 0.5) * N);
      const uy = Math.floor(((dx * Math.sin(r) + dy * Math.cos(r)) / it.s + 0.5) * N);
      if (ux >= 0 && uy >= 0 && ux < N && uy < N && mask(it.type)[uy * N + ux]) return i;
    }
    return -1;
  }

  /* ---------- game state ---------- */
  function newGame(level, lay = layout(level)) {
    return {
      level, lay,
      removed: new Uint8Array(lay.items.length),
      left: lay.items.length,
      tray: [],
      orders: Object.entries(level.orders).map(([type, need]) => ({ type, need, done: 0 })),
      over: null, // 'win' | 'lose'
      peak: 0,
    };
  }
  function clone(g) {
    return { ...g, removed: g.removed.slice(), tray: g.tray.slice(), orders: g.orders.map((o) => o && { ...o }) };
  }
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
  const inTray = (g, type) => g.tray.filter((t) => t === type).length;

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
    const pulled = Math.min(inTray(g, type), need); // waiting in the tray: hop into the new order
    let take = pulled;
    g.tray = g.tray.filter((t) => !(t === type && take-- > 0));
    g.orders[slot] = { type, need, done: pulled };
    events.push({ e: 'newOrder', slot, order: { type, need }, pulled });
    if (pulled >= need) { events.push({ e: 'orderDone', slot }); refill(g, slot, events); }
  }

  /* Tap item `id`. Returns a list of events for the screen to animate (null if not allowed). */
  function tap(g, id) {
    if (g.over || !isFree(g, id)) return null;
    const type = g.lay.items[id].type;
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
      for (let i = g.tray.length - 1; i >= 0; i--) if (g.tray[i] === type) { at = i + 1; break; }
      g.tray.splice(at, 0, type);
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

  /* ---------- solver: is there a way to clear the room? ---------- */
  function solve(level, lay = layout(level), budget = 400000) {
    const seen = new Set();
    let nodes = 0;
    const key = (g) => g.removed.join('') + '|' + g.tray.join(',') + '|' + g.orders.map((o) => o ? `${o.type}${o.done}/${o.need}` : '-').join(',');
    function score(g, id) {
      const t = g.lay.items[id].type;
      if (g.orders.some((o) => o && o.type === t && o.done < o.need)) return 1000;
      const unblocks = g.lay.blockers.filter((b, i) => !g.removed[i] && b.includes(id)).length;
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
        const t = g.lay.items[id].type;
        // two free items of the same kind with the same cover are interchangeable
        const sig = t + ':' + g.lay.items.filter((it) => !g.removed[it.id] && g.lay.blockers[it.id].includes(id)).map((it) => it.id).join('.');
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

  const api = { TRAY_SIZE, roomGeo, overlaps, itemAt, rng, layout, newGame, clone, isFree, freeItems, tap, solve };
  root.TidyRules = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
