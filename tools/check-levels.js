#!/usr/bin/env node
/* Proves every level can be cleared, and measures how hard each one is.
   Usage: node tools/check-levels.js
   A level passes when a winning tap sequence (from the solver, or from a simulated careful
   player) replays from the start to an empty room. Win rates come from tools/players.js. */
const R = require('../js/rules.js');
const P = require('./players.js');
const { LEVELS } = require('../js/levels.js');

let failed = false;
const rows = [];
for (const level of LEVELS) {
  for (const [t, n] of Object.entries(level.items)) if (n % 3) throw new Error(`Level ${level.id}: ${t} count ${n} is not a multiple of 3`);
  for (const [t, n] of Object.entries(level.orders)) if (n % 3 || n > (level.items[t] || 0)) throw new Error(`Level ${level.id}: order ${t} ${n} is invalid`);
  const lay = R.layout(level);
  const careful = P.winRate(level, lay, P.careful, 400);
  const careless = P.winRate(level, lay, P.careless, 400);
  const sol = R.solve(level, lay, 100000);
  const proof = sol.solvable && P.replayWins(level, lay, sol.path) ? 'solver'
    : careful.winPath && P.replayWins(level, lay, careful.winPath) ? 'replayed win' : null;
  if (!proof) failed = true;
  rows.push({
    level: level.id, name: level.name, items: lay.items.length, kinds: Object.keys(level.items).length,
    covered: lay.blockers.filter((b) => b.length).length, layers: P.layers(lay),
    careful: careful.rate + '%', careless: careless.rate + '%', clearable: proof ? `yes (${proof})` : 'NOT PROVEN',
  });
}
console.table(rows);
if (failed) console.log('Some levels are not proven clearable: rerun tools/generate-levels.js or change their seed.');
process.exit(failed ? 1 : 0);
