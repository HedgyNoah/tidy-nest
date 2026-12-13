> **Status 2026-12-13: done.** All the art below is now in the game: the bedroom picture room, the 12-item
> bedroom sheet, the 12 extra items (4 per room), the blue UI set, the logo, the home background and the app icon.
> Nothing more is needed from ChatGPT for the current 10 rooms. The rest of this file is kept for reference.

# Tidy Nest — art still needed (and art that already exists)

Written 2026-12-13. Everything ChatGPT has made so far is saved by the ChatGPT app in
`~/Documents/Codex/2026-12-13/new-chat-4/` (`generated_images/` = the raw images,
`outputs/` = cut-out files). Below, "made" paths are relative to that folder.

Short version:
- **Rooms 2–4** (living room, kitchen, bathroom) already use the new art.
- **Room 1 (bedroom)** art already exists (background + 8 kinds of items) but isn't in the game yet.
  Rooms 5 and 9 reuse the bedroom, so they'll change too.
- **Most of the UI** already exists too, but the game still draws its own in code. About 8 pieces
  are still missing: prompts are in part B.
- **Items:** every room has 8 kinds now. For good variety each room should have **12** kinds:
  **4 more per room, 16 in all**. Prompts are in part C.

Rules for every new image, so it can be cut out automatically:
- Same style as the existing art: chunky dark-plum outlines, soft pastel shading, cute and cozy, Christmas.
- **Fully transparent background**, no shadows on the ground, no text unless asked.
- Item sheets: a **wide image, 4 columns × 2 rows**, one item per cell, items centred in their cell
  and **never crossing into the next cell**.

---

## A. Already made, not yet in the game (no new prompts needed)

| Game element now (drawn in code) | Where in the game | Made by ChatGPT, ready to use | Size (px) |
|---|---|---|---|
| Room 1 bedroom background | `js/art.js` `snowyBedroom()` | `generated_images/exec-54d04dd7-…png` (pink bedroom, same layout as rooms 2–4). Also without a table: `exec-e48c3f09-…png` | 941 × 1672 |
| Bedroom items: candle, mug, present, stocking, gingerbread man, yarn, book, bauble | `js/art.js` ITEMS | `outputs/Tidy-Nest/Items/*-1.png`, `-2`, `-3` (3 looks of each) | 688 on a 1024 square |
| Cloud header (home and game screens) | `css/style.css` `.cloud-header` | `outputs/Tidy-Nest/UI/cloud.png` | 1920 × 672 |
| Rooms map panel / popup panel | `.panel` | `outputs/Tidy-Nest/UI/panel.png`, `panel-inset.png` | 1920 × 1200 |
| Room tiles on the map (open / done / locked) | `.level-tile`, lock badge | `outputs/Tidy-Nest/UI/node-open.png`, `node-done.png`, `node-locked.png` | 768 × 768 |
| Back/home, restart, sound on, sound off buttons | `#homeBtn`, `#soundBtn` | `outputs/Tidy-Nest/UI/back.png`, `restart.png`, `sound-on.png`, `sound-off.png`, `play.png` | 768 × 768 |
| Order card (blank) | `.order` | `outputs/Tidy-Nest/UI/order-blank.png` (the other `order-*` files have a cocoa mug and count baked in, so they can't be used) | 800 × 960 |
| Tray and its slots | `.tray`, `.slot` | `outputs/Tidy-Nest/UI/tray.png`, `slot.png` (blue). Wooden version: `outputs/Christmas-UI/tray.png` | 3680 × 696, 480 |
| "All Tidy!" and "Tray is Full!" popups | `win()`, `lose()` in `js/game.js` | `outputs/Tidy-Nest/UI/all-tidy.png`, `tray-full.png` | 2160 × 1560 |
| Win stars | `starSvg` in `js/game.js` | `outputs/Tidy-Nest/UI/star-filled.png`, `star-empty.png` (half star: `outputs/Christmas-UI/star-half.png`) | 768 / 384 |
| Heart on the "Tray is Full" popup | `ART.heartSvg` | `outputs/Christmas-UI/heart.png` | 384 × 384 |
| Sparkles, confetti, snowflakes | `.sparkle`, `.confetto`, `.flake` | `outputs/Tidy-Nest/Effects/sparkle.png`, `burst.png`, `confetti-1…4.png`, `snow-1/2.png`, `nope.png` (for a blocked tap) | various |
| (Not used yet: future helpers) | — | `outputs/Christmas-UI/pause.png`, `hint.png`, `restart.png` (pink set) | 384 × 384 |
| Extra Christmas items | — | `generated_images/exec-21cb87b7-…png`: pinecone, star ornament, mini tree and a cookie plate are new kinds (its mittens, candy cane, snow globe and teddy repeat the living room's) | sheet 1774 × 887 |

Note: there are two button styles: **blue** (`Tidy-Nest/UI`) and **pink/wooden** (`Christmas-UI`).
Pick one for the whole game. Blue matches the current game.

---

## B. Still missing: UI prompts to paste into ChatGPT

Each says what it replaces in the game today.

1. **Title logo** (replaces the "Tidy Nest" text on the home screen, `.logo`). 1600 × 900, transparent.
   > A game logo that says "Tidy Nest" in chunky, rounded, bubbly white letters with a thick dark-navy outline and a soft drop shadow, slightly tilted, with a little snow-capped bird's nest, a red bow and holly leaves tucked around the letters. Cozy Christmas mobile-game style, matching soft pastel art with thick dark-plum outlines. Fully transparent background, nothing else in the image.

2. **Home screen background** (replaces the pink-blue gradient on the home screen, `#home`). 941 × 1672 portrait.
   > A portrait mobile-game background, 9:16: the outside of a tiny cozy cottage on a snowy Christmas night, warm glowing windows, fairy lights along the roof, a wreath on the door, snowy pine trees, a soft lilac-blue night sky with gentle stars. Leave the middle 60% of the picture calm and simple (soft snow and sky) because a menu panel will sit on top. Same cute pastel style with thick dark-plum outlines as the game's room backgrounds. No text.

3. **Home button** (replaces the little house icon at the top left of the game screen, `#homeBtn`). 768 × 768, transparent.
   > A round glossy sky-blue game button with a thick dark-navy rim and a white highlight on top, with a simple white house icon in the middle. Same style as a set of round blue buttons (play, back, restart, sound). Fully transparent background, no text.

4. **Wide text buttons, blank** (replace the "Play", "Next Room", "Try Again", "Play Again", "Rooms" and "Okay" buttons, `.btn-yellow` / `.btn-blue`). 1200 × 420 each, transparent.
   > Two wide, pill-shaped glossy mobile-game buttons with NO text: one butter-yellow and one sky-blue, each with a thick dark-navy outline, a white glossy highlight along the top and a darker band along the bottom, a few tiny gold sparkles in one corner. One button per image, centred, fully transparent background.

5. **Blank popup with a cloud title bar** (for the "Psst!" messages and the final gift message, `#modal`). 2160 × 1560, transparent.
   > The same popup as the "All Tidy!" one: a cream panel with a sky-blue frame and a puffy blue cloud title bar on top with little gold sparkles, but with NO text anywhere. Fully transparent background.

6. **Order card, completed, blank** (for a filled order, `.order.done`). 800 × 960, transparent.
   > A rounded mint-green mobile-game card with a thick dark-plum outline, an empty space in the middle for an item picture, a darker green label bar at the bottom with no text, and a round green checkmark badge on the top-right corner. Same style as a matching pink blank card. Fully transparent background.

7. **"Coming soon" gift badge** (the little present on rooms that aren't made yet). 384 × 384, transparent.
   > A tiny wrapped Christmas present icon, mint box with a pink ribbon and bow, thick dark-plum outline, cute pastel game style, fully transparent background.

8. **App icon** (replaces `icons/icon-512.png`, `icon-192.png`, `icon-180.png` and `icon.svg`, drawn in code now). 1024 × 1024, square, NOT transparent.
   > A square app icon for a cozy tidy-up game: a cute snow-capped bird's nest holding a tiny wrapped present and a mug of cocoa, on a soft sky-blue background with gentle snowflakes and a pink rug shape below. Thick dark-plum outlines, pastel colours, no text, the artwork filling the square to the edges.

Optional, for later milestones:
- **Helper buttons** (undo, shuffle, "put 3 back"), 768 × 768, in the same round blue style.
- **Final gift screen**: a photo frame object and a "You tidied every room!" background for the personal message after the last room.

---

## C. More items for each room

Every room has **8 kinds** now. The later rooms need up to 12 kinds and currently borrow
items from other rooms. With **12 kinds per room**, each room can stay "its own" and feel
different every time. So: **4 more kinds per room, 16 in all**, on two sheets.

**Sheet 1**: wide image, 4 columns × 2 rows:
> A sprite sheet of 8 cute cozy Christmas items, 4 columns and 2 rows, on a fully transparent background, each item centred in its own cell with plenty of empty space around it and never crossing into another cell, no text, no shadows on the ground. Thick dark-plum outlines, soft pastel shading, chunky and cute, same style as the existing item sheets. Top row (bedroom): fluffy pink bunny slippers, a heart-shaped pillow, a little alarm clock with a bow, a tiny photo frame with a heart. Bottom row (living room): a wooden nutcracker soldier toy, a red gift bag with tissue paper, a sprig of holly with berries, a jingle bell with a ribbon.

**Sheet 2**: wide image, 4 columns × 2 rows:
> (Same first sentences as sheet 1.) Top row (kitchen): a frosted cupcake with a cherry, a whisk, a jar of strawberry jam with a gingham lid, a little apron with a heart pocket. Bottom row (bathroom): a hand mirror, a pink shower cap, a perfume bottle with a bow, a round bath bomb with sprinkles.

(The living room could use the pinecone, star ornament and mini tree that already exist instead
of three of these.)

---

## When the new art is ready

Save it from ChatGPT as before, so it lands in `generated_images/`. Then I can cut everything
out, swap it in, put the new items in the rooms (spread all around each room), rebuild the
levels and prove all 10 rooms can still be cleared.
