/* Tidy Nest — artwork. Every item and room is a picture made with ChatGPT, kept in assets/.
   Items: assets/items/*.png, square, transparent, the item filling about 90% of the square.
   After adding or changing an item picture, regenerate js/shapes.js (tools/make-shapes.html)
   so "covered" uses the new outline, then rebuild the levels (tools/generate-levels.js). */
(function () {
  /* type: [name shown to the player, file in assets/items/] — 12 kinds per room */
  const PNG = {
    // Bedroom
    candle: ['Candle', 'candle'], cocoa: ['Cocoa', 'cocoa'], present: ['Present', 'present'],
    stocking: ['Stocking', 'stocking'], gingerbreadMan: ['Gingerbread Man', 'gingerbread-man'], yarn: ['Yarn', 'yarn'],
    storybook: ['Storybook', 'storybook'], bauble: ['Bauble', 'bauble'], reindeer: ['Plush Reindeer', 'reindeer'],
    slippers: ['Slippers', 'slippers'], alarmClock: ['Alarm Clock', 'alarm-clock'], nightlight: ['Nightlight', 'nightlight'],
    // Living room
    mitten: ['Mittens', 'mitten'], candyCane: ['Candy Cane', 'candy-cane'], snowGlobe: ['Snow Globe', 'snow-globe'],
    teddyBear: ['Teddy Bear', 'teddy-bear'], cookiePlate: ['Cookie Plate', 'cookie-plate'], fairyLights: ['Fairy Lights', 'fairy-lights'],
    scarf: ['Scarf', 'scarf'], toyTrain: ['Toy Train', 'toy-train'], nutcracker: ['Nutcracker', 'nutcracker'],
    giftBag: ['Gift Bag', 'gift-bag'], holly: ['Holly', 'holly'], jingleBell: ['Jingle Bell', 'jingle-bell'],
    // Kitchen
    rollingPin: ['Rolling Pin', 'rolling-pin'], cookieJar: ['Cookie Jar', 'cookie-jar'], cherryPie: ['Cherry Pie', 'cherry-pie'],
    kettle: ['Kettle', 'kettle'], whippedCream: ['Whipped Cream', 'whipped-cream'], ovenMitt: ['Oven Mitt', 'oven-mitt'],
    gingerbreadHouse: ['Gingerbread House', 'gingerbread-house'], milkJug: ['Milk Jug', 'milk-jug'], cupcake: ['Cupcake', 'cupcake'],
    whisk: ['Whisk', 'whisk'], jamJar: ['Jam Jar', 'jam-jar'], apron: ['Apron', 'apron'],
    // Bathroom
    rubberDuck: ['Santa Duck', 'rubber-duck'], soap: ['Soap', 'soap'], toothbrushCup: ['Toothbrush Cup', 'toothbrush-cup'],
    towel: ['Towel', 'towel'], bubbleBath: ['Bubble Bath', 'bubble-bath'], hairbrush: ['Hairbrush', 'hairbrush'],
    pottedPlant: ['Potted Plant', 'potted-plant'], sponge: ['Sponge', 'sponge'], handMirror: ['Hand Mirror', 'hand-mirror'],
    showerCap: ['Shower Cap', 'shower-cap'], perfume: ['Perfume', 'perfume'], bathBomb: ['Bath Bomb', 'bath-bomb'],
  };
  // Draped cloths, one kind per room: this is the folded picture for orders and the tray.
  // The hanging pictures and where they hang are in js/cloths.js (tools/make-cloths.js draws both).
  Object.assign(PNG, {
    'cloth-bedroom': ['Snowflake Cloth', 'cloth-bedroom'], 'cloth-livingRoom': ['Tartan Cloth', 'cloth-livingRoom'],
    'cloth-kitchen': ['Gingham Cloth', 'cloth-kitchen'], 'cloth-bathroom': ['Striped Cloth', 'cloth-bathroom'],
    'cloth-garden': ['Winter Cloth', 'cloth-garden'],
  });
  const ITEMS = {};
  for (const [type, [name, file]] of Object.entries(PNG)) {
    const src = `assets/items/${file}.png`;
    ITEMS[type] = { name, src, svg: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><image href="${src}" width="100" height="100"/></svg>` };
  }

  /* Rooms: a full-screen 941 x 1672 background each.
     `box` is the part of the picture (in its pixels) that the stage covers and items sit
     in: what every phone shows between the orders and the tray (the picture is
     cropped a little at the sides on tall phones). Room units (400 wide, see ROOM in
     js/rules.js) map onto it, so 1 unit = 1.93 picture px.
     `top` / `bottom` fill any strip of screen the picture doesn't reach. */
  const picture = (file, top, bottom) => ({ src: `assets/rooms/${file}.jpg`, size: [941, 1672], box: [85, 440, 771, 1010], top, bottom });
  const ROOMS = {
    bedroom: picture('bedroom', '#f0a5a4', '#f09e68'),
    livingRoom: picture('living-room', '#dccea7', '#f3a564'),
    kitchen: picture('kitchen', '#f2d392', '#f8aa68'),
    bathroom: picture('bathroom', '#dab3ea', '#b9d6fb'),
    garden: picture('garden', '#5b4fb5', '#e3e2ff'),
  };

  window.ART = { ITEMS, ROOMS };
})();
