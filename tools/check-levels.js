#!/usr/bin/env node
/* Proves every level can be cleared, and measures how hard each one is.
   Usage: node tools/check-levels.js   (exits 1 if any level fails)
   A level passes when a winning tap sequence (from the solver, or from a simulated careful
   player) replays from the start to an empty room, a careful player wins at least 65% of the
   time without helpers, and its cloths both hide something and have something on them.
   Win rates come from js/players.js. */
const { run, serve, isMainThread } = require('./parallel.js');
const R = require('../js/rules.js');
const P = require('../js/players.js');
const { LEVELS } = require('../js/levels.js');
const MIN_CAREFUL = 65;

function check(index) {
  const level = LEVELS[index], problems = [];
  for (const [t, n] of Object.entries(level.items)) if (n % 3) problems.push(`${t} count ${n} is not a multiple of 3`);
  for (const [t, n] of Object.entries(level.orders)) if (n % 3 || n > (level.items[t] || 0)) problems.push(`order ${t} ${n} is invalid`);
  const lay = R.layout(level), cloths = lay.items.filter((it) => it.cloth);
  const things = (lists) => new Set(cloths.flatMap((c) => lists[c.id]).filter((i) => !lay.items[i].cloth)).size;
  const underCloth = things(lay.covers), onCloth = things(lay.blockers);
  if (cloths.length && !(underCloth && onCloth)) problems.push('the cloths hide nothing, or nothing lies on them');
  if (lay.items.some((it) => !it.cloth && !R.peeksOut(it, cloths))) problems.push('an item is lost under a cloth');
  const careful = P.winRate(level, lay, P.careful, 1000), careless = P.winRate(level, lay, P.careless, 1000);
  if (careful.rate < MIN_CAREFUL) problems.push(`careful play wins only ${careful.rate}%`);
  const sol = R.solve(level, lay, 100000);
  const proof = sol.solvable && P.replayWins(level, lay, sol.path) ? 'solver'
    : careful.winPath && P.replayWins(level, lay, careful.winPath) ? 'replayed win' : null;
  if (!proof) problems.push('not proven clearable');
  return {
    problems,
    row: {
      level: level.id, name: level.name, room: level.room, items: lay.items.length, kinds: Object.keys(level.items).length,
      covered: lay.blockers.filter((b) => b.length).length, 'under/on cloth': cloths.length ? `${underCloth}/${onCloth}` : '-',
      layers: P.layers(lay), careful: careful.rate + '%', careless: careless.rate + '%', clearable: proof || 'NOT PROVEN',
    },
  };
}

async function main() {
  const results = await run(__filename, LEVELS.map((_, i) => i));
  console.table(results.map((r) => r.row));
  const bad = results.flatMap((r) => r.problems.map((p) => `Level ${r.row.level}: ${p}`));
  if (bad.length) console.log(bad.join('\n') + '\nRerun tools/generate-levels.js, or change the level there.');
  process.exit(bad.length ? 1 : 0);
}

if (isMainThread) main(); else serve(check);
