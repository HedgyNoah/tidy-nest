/* Tidy Nest — simulated players. They measure how hard a level is (tools/), and pick a fair
   arrangement for the shuffle helper (js/rules.js).
   - careless: taps any item it can, at random.
   - careful:  sends order items first; otherwise taps whatever uncovers the most items the
               orders want, preferring kinds already waiting in the tray.
   Neither can see the future, and neither uses the helpers. A real player who plans ahead can
   do better than "careful". */
(function (root) {
  'use strict';
  const R = root.TidyRules || require('./rules.js');

  const careless = (rand) => (g) => {
    const f = R.freeItems(g);
    return f[Math.floor(rand() * f.length)];
  };

  const careful = (rand) => (g) => {
    const f = R.freeItems(g), T = (id) => g.lay.items[id].type;
    const wanted = new Set(g.orders.filter((o) => o && o.done < o.need).map((o) => o.type));
    const waiting = new Set(g.tray.map(T));
    const ord = f.filter((id) => wanted.has(T(id)));
    if (ord.length) return ord[Math.floor(rand() * ord.length)];
    let best = -1e9, pick = [];
    for (const id of f) {
      let v = waiting.has(T(id)) ? 3 : 0;
      for (const i of g.lay.covers[id]) {
        if (g.removed[i]) continue;
        const freed = g.lay.blockers[i].every((j) => j === id || g.removed[j]);
        v += (wanted.has(T(i)) ? 6 : 1) * (freed ? 2 : 1);
      }
      if (v > best) { best = v; pick = [id]; } else if (v === best) pick.push(id);
    }
    return pick[Math.floor(rand() * pick.length)];
  };

  /* Plays g to the end; returns the taps made. */
  function playOut(g, pick) {
    const path = [];
    while (!g.over) { const id = pick(g); path.push(id); R.tap(g, id); }
    return path;
  }

  /* Plays `runs` games; returns the win rate (0–100) and one winning tap sequence, if any. */
  function winRate(level, lay, player, runs = 300, seed = 99) {
    const pick = player(R.rng(seed));
    let wins = 0, winPath = null;
    for (let i = 0; i < runs; i++) {
      const g = R.newGame(level, lay), path = playOut(g, pick);
      if (g.over === 'win') { wins++; if (!winPath) winPath = path; }
    }
    return { rate: Math.round((wins / runs) * 100), winPath };
  }

  /* How many of `runs` careful games, all continuing from the state g, end in a tidy room? */
  function wins(g, runs, seed) {
    const pick = careful(R.rng(seed));
    let n = 0;
    for (let i = 0; i < runs; i++) {
      const h = R.clone(g);
      playOut(h, pick);
      if (h.over === 'win') n++;
    }
    return n;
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

  const api = { careless, careful, winRate, wins, replayWins, layers };
  root.TidyPlayers = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
