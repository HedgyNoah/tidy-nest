/* Tidy Nest — level data. Every level is generated: tools/generate-levels.js writes js/stages.js.
   items:   how many of each kind are in the room. Each must be a multiple of 3.
   orders:  the first orders shown (3 or 6 each). New orders appear as these fill up.
   spots:   where every item sits: [kind, place (js/places.js), x, y, turn, on]. Worked out by
            tools/arrange.js. Run `node tools/check-levels.js` after changing a level: it proves
            the room can be cleared.
   seed:    picks the order in which new orders come up.
   cloths (optional): the 3 draped cloths of the room (js/cloths.js). Then items has 'cloth-<room>': 3. */
(function (root) {
  const LEVELS = root.TidyStages || require('./stages.js');
  root.LEVELS = LEVELS;
  if (typeof module !== 'undefined' && module.exports) module.exports = { LEVELS };
})(typeof window !== 'undefined' ? window : globalThis);
