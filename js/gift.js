/* =====================================================================================
   ✏️  EDIT ME!  This is the personal part of the gift.

   herName:  fills in "Made with love, just for ___ ♥" on the title screen.
   notes:    a line on the "All Tidy!" popup after a room, by room number.
   greeting: the first line of the letter.
   letter:   what she reads after tidying the very last room. One 'quoted' line per
             paragraph, each ending with a comma.
   from:     how the letter is signed.

   If a line has an apostrophe, use the curly one (’) or put the line in "double quotes".
   Anything left empty ('') is simply left out. After saving, run:  node tools/offline-files.js
   so phones that already have the game fetch the new version.
   ===================================================================================== */
window.GIFT = {
  herName: 'my dear',
  notes: {
    1: 'Congrats bbi, let’s see if you can beat it before New Year!',
  },
  greeting: 'Hi dear,',
  letter: [
    'First of all congrats on completing the game for now! If you like it I can add more stages for you to play around some more.',
    'I notice that you’re really into this kind of game recently so I figured I’d make you one, but with a holiday theme to celebrate the Christmas spirit.',
    'I hope this little game I’ve made can bring you so much joy!',
    'I love you',
  ],
  from: 'Your Noah',
};
