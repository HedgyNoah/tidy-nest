/* Simulated players, used to measure how hard a level is.
   - careless: taps any item it can, at random.
   - careful:  sends order items first; otherwise taps whatever uncovers the most items the
               orders want, preferring kinds already waiting in the tray.
   Neither can see the future. A real player who plans ahead can do better than "careful". */
const R = require('../js/rules.js');

const careless = (rand) => (g) => {
  const f = R.freeItems(g);
  return f[Math.floor(rand() * f.length)];
};

const careful = (rand) => (g) => {
  const f = R.freeItems(g), T = (id) => g.lay.items[id].type;
  const wanted = (t) => g.orders.some((o) => o && o.type === t && o.done < o.need);
  const ord = f.filter((id) => wanted(T(id)));
  if (ord.length) return ord[Math.floor(rand() * ord.length)];
  let best = -1e9, pick = [];
  for (const id of f) {
    let v = 0;
    g.lay.items.forEach((it, i) => {
      if (g.removed[i] || !g.lay.blockers[i].includes(id)) return;
      const freed = g.lay.blockers[i].every((j) => j === id || g.removed[j]);
      v += (wanted(it.type) ? 6 : 1) * (freed ? 2 : 1);
    });
    if (g.tray.includes(T(id))) v += 3;
    if (v > best) { best = v; pick = [id]; } else if (v === best) pick.push(id);
  }
  return pick[Math.floor(rand() * pick.length)];
};

/* Plays `runs` games; returns the win rate (0–100) and one winning tap sequence, if any. */
function winRate(level, lay, player, runs = 300, seed = 99) {
  const rand = R.rng(seed);
  let wins = 0, winPath = null;
  for (let i = 0; i < runs; i++) {
    const g = R.newGame(level, lay), pick = player(rand), path = [];
    while (!g.over) { const id = pick(g); path.push(id); R.tap(g, id); }
    if (g.over === 'win') { wins++; if (!winPath) winPath = path; }
  }
  return { rate: Math.round((wins / runs) * 100), winPath };
}

/* Replays a tap sequence from the start; true if it clears the room. */
function replayWins(level, lay, path) {
  const g = R.newGame(level, lay);
  for (const id of path) { if (!R.tap(g, id)) return false; }
  return g.over === 'win';
}

/* How deep the pile goes: the longest chain of "is under". */
function layers(lay) {
  const memo = new Map();
  const depth = (i) => {
    if (memo.has(i)) return memo.get(i);
    const d = 1 + Math.max(0, ...lay.blockers[i].map(depth));
    memo.set(i, d);
    return d;
  };
  return Math.max(...lay.items.map((_, i) => depth(i)));
}

module.exports = { careless, careful, winRate, replayWins, layers };
