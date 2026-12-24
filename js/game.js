/* Tidy Nest — game logic */
(function () {
  'use strict';

  const SAVE_KEY = 'tidynest.save.v1';
  const R = window.TidyRules;
  const { TRAY_SIZE } = R;
  const { ITEMS, ROOMS } = window.ART;
  const LEVELS = window.LEVELS;
  const GIFT = window.GIFT; // her name, the notes and the letter: js/gift.js
  const LOOKS = window.TidyCloths.looks;
  const $ = (id) => document.getElementById(id);

  /* ---------- save ---------- */
  const save = loadSave();
  function loadSave() {
    const base = { unlocked: 1, stars: {}, sound: true, hintClosed: false, letter: false };
    try { return Object.assign(base, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); }
    catch { return base; }
  }
  function writeSave() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch {} }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  /* ---------- sound (tiny synth, no files) ---------- */
  const sfx = (() => {
    let ctx;
    function ensure() {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }
    function tone(freq, start, dur, type = 'sine', vol = 0.15, slideTo) {
      if (!save.sound) return;
      const c = ensure(); if (!c) return;
      const t = c.currentTime + start;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur * 0.8);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(c.destination);
      o.start(t); o.stop(t + dur + 0.03);
    }
    return {
      unlock: ensure,
      pick() { tone(480, 0, 0.13, 'triangle', 0.16, 860); },
      match() { [784, 988, 1319].forEach((f, i) => tone(f, i * 0.06, 0.25, 'sine', 0.13)); },
      order() { tone(1047, 0, 0.16, 'triangle', 0.11); tone(1568, 0.07, 0.22, 'sine', 0.08); },
      win() { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, i * 0.1, 0.4, 'triangle', 0.13)); },
      lose() { [440, 370, 311, 262].forEach((f, i) => tone(f, i * 0.16, 0.32, 'sine', 0.12)); },
      tap() { tone(660, 0, 0.08, 'sine', 0.08); },
      whisk() { tone(300, 0, 0.3, 'sine', 0.1, 900); },
      blocked() { tone(220, 0, 0.12, 'triangle', 0.1, 180); },
    };
  })();

  /* ---------- helpers ---------- */
  const UI = (name) => `assets/ui/${name}.png`;
  const starImg = (on) => `<img src="${UI(on ? 'star-filled' : 'star-empty')}" alt="">`;
  const badge = (src) => `<img class="badge" src="${src}" alt="">`;

  const picture = (src) => `<svg viewBox="0 0 100 100"><image href="${src}" width="100" height="100"/></svg>`;

  /* ---------- screens ---------- */
  function show(id) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
    if (id === 'game') {
      fitStage(); // size the room right away, and again once the browser has laid it out
      layoutTray(true);
      requestAnimationFrame(() => { fitStage(); layoutTray(true); });
    } else { // scroll the map to the room she is at
      const grid = $('levelGrid'), tile = grid.children[nextPlayable() - 1];
      grid.scrollTop = tile.offsetTop - (grid.clientHeight - tile.offsetHeight) / 2;
    }
  }

  /* ---------- home ---------- */
  function renderHome() {
    $('dedication').textContent = `Made with love, just for ${GIFT.herName || 'you'} ♥`;
    $('letterBtn').hidden = !save.letter;
    const grid = $('levelGrid');
    grid.innerHTML = '';
    LEVELS.forEach((level, i) => {
      const n = i + 1;
      const tile = document.createElement('button');
      tile.className = 'level-tile';
      const unlocked = n <= save.unlocked;
      const stars = save.stars[n] || 0;
      let mark = '';
      if (!unlocked) { tile.classList.add('locked'); mark = badge(UI('node-locked')); }
      else if (!stars) { tile.classList.add('current'); mark = badge(UI('node-open')); }
      else mark = badge(UI('node-done'));
      tile.innerHTML = `${mark}<div class="num outlined">${n}</div><div class="rname">${unlocked ? level.name : '???'}</div>
        <div class="stars">${stars ? [1, 2, 3].map((k) => starImg(k <= stars)).join('') : ''}</div>`;
      tile.addEventListener('click', () => {
        sfx.tap();
        if (!unlocked) return toast('Tidy the room before it to unlock this one!');
        startLevel(n);
      });
      grid.appendChild(tile);
    });
  }
  function nextPlayable() {
    return Math.min(save.unlocked, LEVELS.length);
  }
  function toast(text) {
    openModal({ title: 'Psst!', body: text, buttons: [{ label: 'Okay', icon: 'node-done', onClick: closeModal }] });
  }

  function makeSnow() {
    const snow = document.querySelector('.snow');
    for (let i = 0; i < 26; i++) {
      const f = document.createElement('div');
      f.className = 'flake' + (i % 2 ? ' alt' : '');
      const size = 9 + Math.random() * 12;
      Object.assign(f.style, {
        left: Math.random() * 100 + '%', width: size + 'px', height: size + 'px',
        animationDuration: 7 + Math.random() * 9 + 's', animationDelay: -Math.random() * 16 + 's',
      });
      f.style.setProperty('--drift', (Math.random() * 60 - 30) + 'px');
      snow.appendChild(f);
    }
  }

  /* ---------- game state ---------- */
  // state.g is the rules engine (js/rules.js). Everything below just draws and animates it.
  let state = null;
  const stage = $('stage'), trayEl = $('tray'), fly = $('fly');
  const backdrop = $('backdrop'), backdropImg = backdrop.querySelector('img');
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  for (let i = 0; i < TRAY_SIZE; i++) {
    const s = document.createElement('div'); s.className = 'slot'; trayEl.appendChild(s);
  }

  function startLevel(n) {
    closeModal();
    drawBoard(n, R.newGame(LEVELS[n - 1]));
    state.itemEls.forEach((el) => el.classList.add('drop'));
  }

  /* Draws the whole room, the orders and the tray from the rules state `g`. It makes a new
     `state` object, so animations still running for the old one are dropped (they all check
     that `state` is still theirs). */
  function drawBoard(n, g) {
    const level = LEVELS[n - 1], pic = ROOMS[level.room];
    fly.innerHTML = '';
    state = { n, level, g, pic, trayEls: [], itemEls: [], cards: [], chains: [], landing: [] };

    $('levelNum').textContent = `Room ${n}`;
    $('levelName').textContent = level.name;
    backdrop.style.background = `url(${pic.src}) center / cover, linear-gradient(${pic.top} 50%, ${pic.bottom} 50%)`;
    backdropImg.src = pic.src;

    const ordersEl = $('orders');
    ordersEl.innerHTML = '';
    g.orders.forEach((o, slot) => {
      const el = document.createElement('div');
      el.className = 'order';
      ordersEl.appendChild(el);
      state.cards.push(el);
      state.chains.push(Promise.resolve());
      state.landing.push([]);
      if (o) renderCard(slot, o, o.done);
      else { el.innerHTML = '<div class="order-check"></div>'; el.classList.add('done'); } // nothing left to ask for
    });

    stage.innerHTML = '';
    g.lay.items.forEach((it, i) => {
      if (g.removed[it.id]) return;
      const d = document.createElement('div');
      d.className = 'item ' + (it.cloth ? 'cloth' : it.pose);
      const turned = it.cloth ? 'none' : `scaleY(${it.flat}) rotate(${it.rot.toFixed(1)}deg)`;
      Object.assign(d.style, {
        left: ((it.cx - it.s / 2) / R.ROOM.w) * 100 + '%',
        top: ((it.cy - it.s / 2) / R.ROOM.h) * 100 + '%',
        width: (it.s / R.ROOM.w) * 100 + '%',
        height: (it.s / R.ROOM.h) * 100 + '%',
        zIndex: 10 + i,
        transform: turned,
      });
      d.style.setProperty('--d', (0.15 + i * 0.025).toFixed(3) + 's');
      d.innerHTML = it.cloth ? picture(LOOKS[it.look].src) : ITEMS[it.type].svg;
      if (it.pose === 'stand') { // a shadow falling to the right from where it touches the ground
        const w = Math.max(0.46, it.foot.w) * 1.5, shade = document.createElement('i');
        Object.assign(shade.style, { left: (0.62 + it.foot.x - w / 2) * 100 + '%', top: (0.49 + it.foot.y - w * 0.19) * 100 + '%', width: w * 100 + '%', height: w * 38 + '%' });
        if (it.foam) { shade.className = 'foam'; d.append(shade); } else d.prepend(shade);
      }
      stage.appendChild(d);
      state.itemEls[it.id] = d;
    });

    for (const id of g.tray) {
      const t = document.createElement('div');
      t.className = 'tray-item moving';
      t.innerHTML = ITEMS[g.lay.items[id].type].svg;
      fly.appendChild(t);
      state.trayEls.push({ id, el: t });
    }
    renderHelpers();
    show('game');
  }

  /* ---------- helpers ---------- */
  const helperBtns = [...document.querySelectorAll('.helper')];
  const HELPER_NAMES = { undo: 'Undo', shuffle: 'Shuffle', putBack: 'Put 3 back' };
  function renderHelpers() {
    for (const btn of helperBtns) {
      const left = state.g.helpers[btn.dataset.helper];
      btn.disabled = !left;
      btn.querySelector('.count').textContent = left;
      btn.setAttribute('aria-label', `${HELPER_NAMES[btn.dataset.helper]}, ${left} left`);
    }
  }
  function useHelper(name) {
    const { n, g, itemEls } = state;
    if (!R.help(g, name)) { // nothing to undo, shuffle or put back right now: it costs nothing
      const btn = helperBtns.find((b) => b.dataset.helper === name);
      btn.classList.remove('no'); btn.offsetWidth; btn.classList.add('no');
      return sfx.blocked();
    }
    closeModal();
    drawBoard(n, g);
    // a little pop for what changed: everything that was shuffled, or what came back
    state.itemEls.forEach((el, id) => { if (name === 'shuffle' ? !g.lay.items[id].cloth : !itemEls[id]) el.classList.add('back'); });
    sfx.match();
  }
  helperBtns.forEach((btn) => btn.addEventListener('click', () => useHelper(btn.dataset.helper)));

  /* ---------- order cards ---------- */
  function renderCard(slot, order, done) {
    const el = state.cards[slot];
    el.classList.remove('done');
    el.dataset.need = order.need;
    el.innerHTML = `<div class="order-icon">${ITEMS[order.type].svg}</div>
      <div class="order-count outlined">${done}/${order.need}</div>
      <div class="order-check"></div>`;
  }
  function setCount(slot, done) {
    const el = state.cards[slot];
    el.querySelector('.order-count').textContent = `${done}/${el.dataset.need}`;
    el.classList.remove('bump'); el.offsetWidth; el.classList.add('bump');
  }
  async function swapCard(slot, order) {
    if (!order) return; // nothing left to ask for: the card stays ticked
    const el = state.cards[slot];
    el.classList.add('swap');
    await wait(170);
    renderCard(slot, order, 0);
    el.classList.remove('swap');
    await wait(150);
  }
  // run card animations for one slot in order; stale ones from a restarted level are skipped
  function queue(slot, fn) {
    const s = state;
    s.chains[slot] = s.chains[slot].then(() => (state === s ? fn() : null)).catch(() => {});
  }

  /* ---------- room ---------- */
  function nudge(el) { // a covered cloth sways, anything else wiggles (css)
    el.classList.remove('nudge', 'drop', 'back'); el.offsetWidth; el.classList.add('nudge');
    sfx.blocked();
  }
  // take an item out of the room and return a flying copy at the same spot
  function lift(id) {
    const el = state.itemEls[id], it = state.g.lay.items[id];
    const r = el.getBoundingClientRect();
    // a cloth flies off as its small folded picture, the size of the other items
    const w = ((it.cloth ? state.level.itemSize : it.s) / R.ROOM.w) * stage.clientWidth;
    const t = document.createElement('div');
    t.className = 'tray-item';
    t.innerHTML = ITEMS[it.type].svg;
    Object.assign(t.style, {
      left: r.left + r.width / 2 - w / 2 + 'px', top: r.top + r.height / 2 - w / 2 + 'px',
      width: w + 'px', height: w + 'px', transform: it.cloth ? 'rotate(0deg) scale(.5)' : el.style.transform,
    });
    fly.appendChild(t);
    if (it.cloth) { // meanwhile the big cloth is whisked away
      el.classList.remove('nudge', 'drop', 'back');
      el.classList.add('whisk');
      setTimeout(() => el.remove(), 400);
      sfx.whisk();
    } else el.remove();
    state.itemEls[id] = null;
    return t;
  }

  /* ---------- tray ---------- */
  function fitStage() {
    if (!state) return;
    const wrap = $('stageWrap').getBoundingClientRect(), { pic } = state;
    // The picture covers the screen (cropped at the sides if needed) and the
    // stage sits over its play area. The play area must fit between the orders and the tray;
    // ideally the picture's bottom edge meets the screen's bottom edge.
    const [bx, by, bw, bh] = pic.box, [iw, ih] = pic.size;
    const screen = $('game').getBoundingClientRect();
    const cover = Math.max(screen.width / iw, screen.height / ih);
    const s = Math.max(0.05, Math.min(cover, wrap.width / bw, (wrap.height - 8) / bh));
    const w = bw * s, h = bh * s;
    const natural = wrap.top + (wrap.height - h) / 2;
    const top = Math.min(Math.max(screen.bottom - (ih - by) * s, wrap.top + 4), wrap.bottom - h - 4);
    const left = wrap.left + (wrap.width - w) / 2;
    Object.assign(stage.style, { width: w + 'px', height: h + 'px', top: top - natural + 'px' });
    Object.assign(backdropImg.style, {
      width: iw * s + 'px', height: ih * s + 'px',
      left: left - bx * s - screen.left + 'px', top: top - by * s - screen.top + 'px',
    });
  }
  function placeInSlot(el, i) {
    const r = trayEl.children[i].getBoundingClientRect(), pad = r.width * 0.07;
    Object.assign(el.style, {
      left: r.left + pad + 'px', top: r.top + pad + 'px',
      width: r.width - pad * 2 + 'px', height: r.height - pad * 2 + 'px',
    });
  }
  function layoutTray(instant) {
    if (!state) return;
    state.trayEls.forEach((t, i) => {
      if (instant) t.el.classList.remove('moving');
      placeInSlot(t.el, i);
      if (instant) { t.el.offsetWidth; t.el.classList.add('moving'); }
    });
    trayEl.classList.toggle('danger', state.trayEls.length >= TRAY_SIZE - 1);
  }
  /* ---------- tapping ---------- */
  // Taps are matched to items by their painted outline (the same one the rules use for
  // "covered"), so transparent corners of a picture never catch a tap.
  // (The listener is on the area around the stage: a cloth can hang a little outside the room.)
  $('stageWrap').addEventListener('pointerdown', (e) => {
    if (!state || state.g.over) return;
    const box = stage.getBoundingClientRect();
    const id = R.itemAt(state.g, ((e.clientX - box.left) / box.width) * R.ROOM.w, ((e.clientY - box.top) / box.height) * R.ROOM.h);
    if (id < 0) return;
    e.preventDefault();
    const el = state.itemEls[id];
    if (!R.isFree(state.g, id)) return nudge(el);
    const events = R.tap(state.g, id);
    if (events) play(events);
  });

  function play(events) {
    const s = state;
    for (const ev of events) {
      switch (ev.e) {
        case 'toOrder': {
          const t = lift(ev.id);
          sfx.pick();
          queue(ev.slot, () => { s.landing[ev.slot].push(flyInto(t, ev.slot).then(() => state === s && setCount(ev.slot, ev.done))); });
          break;
        }
        case 'orderDone':
          queue(ev.slot, async () => {
            await Promise.all(s.landing[ev.slot]);
            s.landing[ev.slot] = [];
            s.cards[ev.slot].classList.add('done');
            sfx.match();
            await wait(350);
          });
          break;
        case 'newOrder': {
          queue(ev.slot, () => swapCard(ev.slot, ev.order));
          if (ev.order && ev.pulled.length) { // matching items waiting in the tray hop into the new order
            const group = s.trayEls.filter((x) => ev.pulled.includes(x.id));
            s.trayEls = s.trayEls.filter((x) => !group.includes(x));
            layoutTray();
            group.forEach((x) => { // lift them out of the tray right away, then fly once the card is ready
              x.el.style.top = parseFloat(x.el.style.top) - x.el.offsetHeight * 0.9 + 'px';
              x.el.style.transform = 'scale(.85)';
            });
            group.forEach((x, i) => queue(ev.slot, () => {
              s.landing[ev.slot].push(flyInto(x.el, ev.slot).then(() => state === s && setCount(ev.slot, i + 1)));
            }));
          }
          break;
        }
        case 'toTray': {
          const t = lift(ev.id);
          sfx.pick();
          s.trayEls.splice(ev.index, 0, { id: ev.id, el: t });
          t.offsetWidth; // commit start position
          t.classList.add('moving');
          t.style.transform = 'rotate(0deg)';
          layoutTray();
          break;
        }
        case 'win':
          Promise.all(s.chains)
            .then(() => Promise.all(s.landing.flat()))
            .then(() => wait(350))
            .then(() => state === s && win());
          break;
        case 'lose':
          setTimeout(() => state === s && lose(), 600);
          break;
      }
    }
  }

  function flyInto(t, slot) {
    return new Promise((done) => {
      const target = state.cards[slot].querySelector('.order-icon').getBoundingClientRect();
      t.classList.remove('moving');
      t.offsetWidth;
      t.classList.add('to-order');
      Object.assign(t.style, {
        left: target.left + 'px', top: target.top + 'px', width: target.width + 'px', height: target.height + 'px',
        transform: 'rotate(0deg)', opacity: '0',
      });
      setTimeout(() => {
        t.remove();
        sparkles(target.left + target.width / 2, target.top + target.height / 2);
        sfx.order();
        done();
      }, 520);
    });
  }

  function sparkles(x, y) {
    for (let i = 0; i < 10; i++) {
      const s = document.createElement('div');
      s.className = 'sparkle';
      const a = (i / 10) * Math.PI * 2, d = 40 + Math.random() * 30;
      Object.assign(s.style, { left: x - 7 + 'px', top: y - 7 + 'px' });
      s.style.setProperty('--dx', Math.cos(a) * d + 'px');
      s.style.setProperty('--dy', Math.sin(a) * d + 'px');
      document.body.appendChild(s);
      setTimeout(() => s.remove(), 600);
    }
  }

  /* ---------- end of level ---------- */
  function win() {
    const { n } = state;
    const peak = state.g.peak;
    const stars = peak <= 4 ? 3 : peak <= 5 ? 2 : 1;
    save.stars[n] = Math.max(save.stars[n] || 0, stars);
    save.unlocked = Math.max(save.unlocked, n + 1);
    const isLast = n === LEVELS.length;
    const note = (GIFT.notes[n] || 'The next room is unlocked!').replace(/</g, '&lt;');
    if (isLast) save.letter = true;
    writeSave();
    sfx.win();
    confetti();
    openModal({
      title: 'All Tidy!', art: 'all-tidy',
      body: `<div class="big-stars">${[1, 2, 3].map((i) => starImg(i <= stars)).join('')}</div>
        ${isLast ? 'Every single room is tidy!<br>There’s something here for you…' : note}`,
      buttons: [
        { label: 'Again', icon: 'restart', onClick: () => startLevel(n) },
        isLast
          ? { label: 'Open', icon: 'heart', main: true, onClick: () => { goHome(); openLetter(); confetti(); } }
          : { label: 'Next Room', icon: 'play', main: true, onClick: () => startLevel(n + 1) },
      ],
    });
  }

  function lose() {
    sfx.lose();
    // helpers that get her out of a full tray, while there are uses left
    const rescue = [{ name: 'putBack', icon: 'put-back' }, { name: 'undo', icon: 'undo' }]
      .filter(({ name }) => state.g.helpers[name])
      .map(({ name, icon }) => ({ label: HELPER_NAMES[name], icon, main: true, onClick: () => useHelper(name) }));
    openModal({
      title: 'Tray is Full!', art: 'tray-full',
      body: `<img class="popup-heart" src="${UI('heart')}" alt="">No more room in the tray.<br>${rescue.length ? 'A little help?' : 'Let’s give it another go!'}`,
      rescue,
      buttons: [
        { label: 'Rooms', icon: 'back', onClick: goHome },
        { label: 'Try Again', icon: 'restart', main: !rescue.length, onClick: () => startLevel(state.n) },
      ],
    });
  }

  /* The letter after the last room. Its words come from js/gift.js, always as plain text. */
  function openLetter() {
    const page = document.createElement('div');
    const add = (text, cls) => {
      const p = document.createElement('p');
      p.textContent = text;
      if (cls) p.className = cls;
      page.appendChild(p);
    };
    if (GIFT.greeting) add(GIFT.greeting, 'dear');
    GIFT.letter.forEach((line) => add(line));
    if (GIFT.from) add(GIFT.from, 'from');
    openModal({ title: 'A letter for you', art: 'letter', body: page, buttons: [{ label: 'Close', icon: 'heart', main: true, onClick: closeModal }] });
  }

  function goHome() {
    closeModal();
    fly.innerHTML = '';
    state = null;
    renderHome();
    show('home');
  }

  /* ---------- modal & confetti ---------- */
  // art: a popup picture with its title drawn in ('all-tidy', 'tray-full'), or the paper 'letter';
  // otherwise a plain panel with the title on a cloud. body: HTML, or an element. Buttons are
  // round picture buttons with a label; `rescue` ones get a row of their own above the others.
  function openModal({ title, body, buttons, art, rescue = [] }) {
    $('popup').className = 'popup' + (art ? ' art art-' + art : '') + (rescue.length ? ' two-rows' : '');
    $('popupTitle').textContent = title;
    if (typeof body === 'string') $('popupBody').innerHTML = body;
    else $('popupBody').replaceChildren(body);
    const box = $('popupButtons');
    box.innerHTML = '';
    for (const group of [rescue, buttons]) {
      if (!group.length) continue;
      const line = document.createElement('div');
      line.className = 'button-row';
      for (const b of group) {
        const btn = document.createElement('button');
        btn.className = 'round-btn' + (b.main ? ' main' : '');
        btn.innerHTML = `<img src="${UI(b.icon)}" alt=""><span class="outlined">${b.label}</span>`;
        btn.addEventListener('click', () => { sfx.tap(); b.onClick(); });
        line.appendChild(btn);
      }
      box.appendChild(line);
    }
    $('modal').hidden = false;
  }
  function closeModal() { $('modal').hidden = true; }

  function confetti() {
    const box = $('confetti');
    for (let i = 0; i < 60; i++) {
      const c = document.createElement('div');
      c.className = 'confetto';
      Object.assign(c.style, {
        left: Math.random() * 100 + '%', backgroundImage: `url(${UI('confetti-' + ((i % 4) + 1))})`,
        animationDuration: 1.8 + Math.random() * 1.8 + 's', animationDelay: Math.random() * 0.6 + 's',
      });
      c.style.setProperty('--dx', Math.random() * 160 - 80 + 'px');
      c.style.setProperty('--rot', Math.random() * 900 - 450 + 'deg');
      box.appendChild(c);
      setTimeout(() => c.remove(), 4200);
    }
  }

  /* ---------- wiring ---------- */
  $('playBtn').addEventListener('click', () => { sfx.unlock(); sfx.tap(); startLevel(nextPlayable()); });
  $('letterBtn').addEventListener('click', () => { sfx.tap(); openLetter(); confetti(); });
  $('homeBtn').addEventListener('click', () => { sfx.tap(); goHome(); });
  const soundBtn = $('soundBtn');
  soundBtn.classList.toggle('muted', !save.sound);
  soundBtn.addEventListener('click', () => {
    save.sound = !save.sound; writeSave();
    soundBtn.classList.toggle('muted', !save.sound);
    sfx.tap();
  });
  document.addEventListener('pointerdown', () => sfx.unlock(), { once: true });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  window.addEventListener('resize', () => { if (state) { fitStage(); layoutTray(true); } });

  // "Add to Home Screen" hint for iPhone Safari (not shown once installed)
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (isIOS && !standalone && !save.hintClosed) $('installHint').hidden = false;
  $('hintClose').addEventListener('click', () => { $('installHint').hidden = true; save.hintClosed = true; writeSave(); });

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  makeSnow();
  renderHome();
  show('home');
})();
