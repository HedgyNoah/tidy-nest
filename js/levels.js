/* Tidy Nest — level data.
   items:   how many of each kind are in the room. Each must be a multiple of 3.
   orders:  the first orders shown (3 or 6 each). New orders appear as these fill up.
   seed:    picks the layout. Run `node tools/check-levels.js` after changing a level:
            it proves the room can be cleared, and suggests a seed if it can't.
   spread (optional): lower packs items closer together, so more end up underneath others. */
(function (root) {
  // Every level is generated (tools/generate-levels.js writes js/stages.js).
  const STAGES = root.TidyStages || (typeof require !== 'undefined' ? require('./stages.js') : []);
  const LEVELS = STAGES.slice();


  /* Rooms planned next (shown as "coming soon" on the map). */
  const UPCOMING = ['Cocoa Café', 'Starry Attic'];

  root.LEVELS = LEVELS;
  root.UPCOMING = UPCOMING;
  if (typeof module !== 'undefined' && module.exports) module.exports = { LEVELS, UPCOMING };
})(typeof window !== 'undefined' ? window : globalThis);
