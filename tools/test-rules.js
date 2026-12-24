#!/usr/bin/env node
/* Checks that the rules (js/rules.js) behave as described at the top of that file.
   Usage: node tools/test-rules.js   (stops with an error if anything is wrong) */
const assert = require('assert');
const SHAPES = require('../js/shapes.js');
const R = require('../js/rules.js');
const P = require('../js/players.js');
const { LEVELS } = require('../js/levels.js');
const { ROOMS, KINDS: RESTS } = require('../js/places.js');
/* Things in a level that are somewhere they don't belong, or standing on nothing. */
const misplaced = (level, items) => items.filter((it) => {
  if (it.cloth) return false;
  const { at, x, y, on } = it.spot, place = ROOMS[level.room][at];
  if (!place.kinds[it.type] || (on === 'under' && RESTS[it.type][0] !== 'lie')) return true;
  if (typeof on === 'number') return false; // stacked on another one
  if (place.hooks) return !place.hooks.some((h) => h[0] === x && h[1] === y);
  const [x0, y0, x1, y1] = place.box;
  return x < x0 || x > x1 || y < y0 || y > y1 || (place.inside && !place.inside(x, y));
}).map((it) => `${level.name}: ${it.type} at ${it.spot.at}`);

// Hand-made rooms use plain squares, fully painted, so it is obvious what covers what.
const KINDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'cloth-test'];
for (const k of KINDS) SHAPES.masks[k] = Buffer.alloc((SHAPES.size * SHAPES.size) / 8, 255).toString('base64');
const at = (type, cx, cy, more = {}) => ({ type, look: type, cx, cy, s: 40, rot: 0, layer: cy, cloth: type.startsWith('cloth'), ...more });
/* A game with these items and first orders. ids follow `layer`, so items are listed back to front. */
function game(items, orders) {
  const counts = {};
  for (const it of items) counts[it.type] = (counts[it.type] || 0) + 1;
  return R.newGame({ seed: 1, items: counts, orders }, R.pile(items, Object.keys(counts)));
}
const row = (types) => game(types.map((t, i) => at(t, 50 * i, 100, { layer: i })), { h: 3 }); // side by side, nothing covered
// what a player can see, plus the score; not the undo history or the helper counts
const seen = (g) => JSON.stringify([[...g.removed], g.tray, g.orders, g.left, g.over, g.peak, g.lay.items]);
const kindsLeft = (g) => g.lay.items.filter((it) => !g.removed[it.id]).map((it) => it.type).sort().join();

const tests = {
  'a cloth is stuck until everything on it is gone, then goes to its order'() {
    const g = game([at('cloth-test', 100, 100, { s: 160 }), at('a', 60, 110), at('b', 140, 120)], { 'cloth-test': 3 });
    assert.strictEqual(R.tap(g, 0), null);
    R.tap(g, 1);
    assert.strictEqual(R.tap(g, 0), null);
    R.tap(g, 2);
    assert.strictEqual(R.tap(g, 0)[0].e, 'toOrder');
    assert.strictEqual(g.orders[0].done, 1);
  },
  'a cloth blocks what lies under it'() {
    const g = game([at('a', 100, 100), at('cloth-test', 180, 110, { s: 160 })], { a: 3 });
    assert.strictEqual(R.tap(g, 0), null);
    assert.ok(R.tap(g, 1));
    assert.ok(R.tap(g, 0));
  },
  'an overlap too thin to see does not block, a visible one does'() {
    const covered = (gap) => !R.isFree(game([at('a', 100, 100), at('b', 100 + gap, 100, { layer: 101 })], { a: 3 }), 0);
    assert.strictEqual(covered(39), false); // 1/40 of the item
    assert.strictEqual(covered(36), true); // 4/40
  },
  'tapping finds the item or cloth whose picture is there'() {
    const g = game([at('cloth-test', 100, 100, { s: 160 }), at('a', 60, 110)], { a: 3 });
    assert.strictEqual(R.itemAt(g, 60, 110), 1);
    assert.strictEqual(R.itemAt(g, 150, 60), 0);
    assert.strictEqual(R.itemAt(g, 300, 300), -1);
  },
  'everything sits on a place where it belongs, and the level lists every item once'() {
    for (const level of LEVELS) {
      const { items } = R.layout(level), counts = {};
      assert.deepStrictEqual(misplaced(level, items), []);
      for (const it of items) counts[it.type] = (counts[it.type] || 0) + 1;
      assert.deepStrictEqual(counts, { ...counts, ...level.items });
      assert.strictEqual(items.length, Object.values(level.items).reduce((a, b) => a + b, 0));
    }
  },
  'an item that lies flat is tapped where it is drawn'() {
    const g = game([at('a', 100, 100, { flat: 0.5 })], { a: 3 });
    assert.strictEqual(R.itemAt(g, 100, 109), 0);
    assert.strictEqual(R.itemAt(g, 100, 112), -1);
  },
  'undo brings back exactly what was there, 3 times'() {
    const level = LEVELS[3], g = R.newGame(level), before = [];
    for (let i = 0; i < 4; i++) { before.push(seen(g)); R.tap(g, R.freeItems(g)[0]); }
    for (let i = 3; i > 0; i--) { assert.ok(R.help(g, 'undo')); assert.strictEqual(seen(g), before[i]); }
    assert.strictEqual(R.help(g, 'undo'), false); // used up
    assert.strictEqual(seen(g), before[1]);
  },
  'undo gets out of a full tray'() {
    const g = row(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
    for (let i = 0; i < 6; i++) R.tap(g, i);
    const before = seen(g);
    R.tap(g, 6);
    assert.strictEqual(g.over, 'lose');
    assert.ok(R.help(g, 'undo'));
    assert.strictEqual(seen(g), before);
    assert.strictEqual(g.over, null);
  },
  'put back returns the last 3 picked, also from a full tray, and can not be undone'() {
    const g = row(['a', 'b', 'c', 'a', 'd', 'e', 'f']);
    for (let i = 0; i < 7; i++) R.tap(g, i);
    assert.strictEqual(g.over, 'lose');
    assert.ok(R.help(g, 'putBack'));
    assert.strictEqual(g.over, null);
    assert.deepStrictEqual(R.freeItems(g), [4, 5, 6]);
    assert.deepStrictEqual([...g.tray].sort(), [0, 1, 2, 3]);
    assert.strictEqual(g.left, 3);
    assert.strictEqual(R.help(g, 'undo'), false);
    assert.ok(R.tap(g, 5));
  },
  'put back leaves alone what already went into an order'() {
    const g = row(['a', 'h', 'b']);
    R.tap(g, 0); R.tap(g, 1); R.tap(g, 2);
    assert.ok(R.help(g, 'putBack'));
    assert.deepStrictEqual(R.freeItems(g), [0, 2]);
    assert.strictEqual(g.orders[0].done, 1);
  },
  'shuffle moves kinds around, keeps their counts and the cloths, and stays winnable'() {
    for (const level of [LEVELS[2], LEVELS[9], LEVELS[19]]) {
      const g = R.newGame(level), rand = R.rng(5);
      for (let i = 0; i < 4; i++) { const f = R.freeItems(g); R.tap(g, f[Math.floor(rand() * f.length)]); }
      const kinds = kindsLeft(g), old = g.lay, cloths = (lay) => JSON.stringify(lay.items.filter((it) => it.cloth));
      assert.ok(R.help(g, 'shuffle'), level.name);
      assert.strictEqual(kindsLeft(g), kinds);
      assert.strictEqual(cloths(g.lay), cloths(old));
      assert.notDeepStrictEqual(g.lay.items.map((it) => it.type), old.items.map((it) => it.type));
      assert.deepStrictEqual(misplaced(level, g.lay.items.filter((it) => !g.removed[it.id])), []);
      const draped = g.lay.items.filter((it) => it.cloth && !g.removed[it.id]);
      assert.ok(g.lay.items.every((it) => it.cloth || g.removed[it.id] || R.peeksOut(it, draped)), 'an item is lost under a cloth');
      assert.ok(P.wins(g, 200, 1) > 0, level.name);
      assert.strictEqual(R.help(g, 'undo'), false);
    }
  },
  'helpers that can do nothing say so and cost nothing'() {
    const g = game([at('a', 0, 0), at('a', 100, 0, { layer: 1 }), at('a', 200, 0, { layer: 2 })], { a: 3 });
    const uses = { ...g.helpers };
    for (const name of ['undo', 'shuffle', 'putBack']) assert.strictEqual(R.help(g, name), false, name);
    assert.deepStrictEqual(g.helpers, uses);
    for (let i = 0; i < 3; i++) R.tap(g, i);
    assert.strictEqual(g.over, 'win');
    for (const name of ['undo', 'shuffle', 'putBack']) assert.strictEqual(R.help(g, name), false, name);
  },
  'every level can be won, and also after using helpers'() {
    for (const level of LEVELS) {
      const lay = R.layout(level);
      assert.ok(P.winRate(level, lay, P.careful, 100).winPath, level.name);
      const g = R.newGame(level, lay);
      R.tap(g, R.freeItems(g)[0]);
      R.help(g, 'putBack');
      assert.ok(P.wins(g, 100, 1) > 0, level.name);
    }
  },
};
for (const [name, test] of Object.entries(tests)) { test(); console.log('ok  ' + name); }
