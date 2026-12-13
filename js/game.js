/* Tidy Nest — game logic */
(function () {
  'use strict';

  // ✏️ Personal touch: shown on the title screen.
  const DEDICATION = 'Made with love, just for you ♥';

  const SAVE_KEY = 'tidynest.save.v1';
  const R = window.TidyRules;
  const { TRAY_SIZE } = R;
  const { ITEMS, ROOMS } = window.ART;
  const LEVELS = window.LEVELS;
  const $ = (id) => document.getElementById(id);

  /* ---------- save ---------- */
  const save = loadSave();
  function loadSave() {
    const base = { unlocked: 1, stars: {}, sound: true, hintClosed: false };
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
      blocked() { tone(220, 0, 0.12, 'triangle', 0.1, 180); },
    };
  })();

  /* ---------- helpers ---------- */
  const UI = (name) => `assets/ui/${name}.png`;
  const starImg = (on) => `<img src="${UI(on ? 'star-filled' : 'star-empty')}" alt="">`;
  const badge = (src) => `<img class="badge" src="${src}" alt="">`;

  /* ---------- screens ---------- */
  function show(id) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
    if (id === 'game') {
      fitStage(); // size the room right away, and again once the browser has laid it out
      requestAnimationFrame(() => { fitStage(); layoutTray(true); });
    }
  }

  /* ---------- home ---------- */
  function renderHome() {
    $('dedication').textContent = DEDICATION;
    const grid = $('levelGrid');
    grid.innerHTML = '';
    const total = LEVELS.length + window.UPCOMING.length;
    for (let n = 1; n <= total; n++) {
      const level = LEVELS[n - 1];
      const name = level ? level.name : window.UPCOMING[n - 1 - LEVELS.length];
      const tile = document.createElement('button');
      tile.className = 'level-tile';
      const unlocked = n <= save.unlocked;
      const stars = save.stars[n] || 0;
      let mark = '';
      if (!unlocked) { tile.classList.add('locked'); mark = badge(UI('node-locked')); }
      else if (!level) { tile.classList.add('soon'); mark = badge(ITEMS.present.src); }
      else if (!stars) { tile.classList.add('current'); mark = badge(UI('node-open')); }
      else mark = badge(UI('node-done'));
      tile.innerHTML = `${mark}<div class="num outlined">${n}</div><div class="rname">${level || unlocked ? name : '???'}</div>
        <div class="stars">${level && stars ? [1, 2, 3].map((i) => starImg(i <= stars)).join('') : ''}</div>`;
      tile.addEventListener('click', () => {
        sfx.tap();
        if (!unlocked) return toast('Tidy the room before it to unlock this one!');
        if (!level) return toast(`“${name}” is still being decorated… coming soon! 🎁`);
        startLevel(n);
      });
      grid.appendChild(tile);
    }
  }
  function nextPlayable() {
    const n = Math.min(save.unlocked, LEVELS.length);
    return n;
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
    const level = LEVELS[n - 1];
    closeModal();
    fly.innerHTML = '';
    const g = R.newGame(level);
    // safety net for new or edited levels (node tools/check-levels.js does the full check)
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) setTimeout(() => {
      if (!R.solve(level, g.lay, 50000).solvable) console.warn(`Room ${n}: the quick check found no way through. Run: node tools/check-levels.js`);
    }, 1500);
    const geo = R.roomGeo(level.room), room = ROOMS[level.room];
    const pic = typeof room === 'function' ? null : room; // picture rooms fill the whole screen
    state = { n, level, g, geo, pic, trayEls: [], itemEls: [], cards: [], chains: [], landing: [], over: false };

    $('levelNum').textContent = `Room ${n}`;
    $('levelName').textContent = level.name;

    const ordersEl = $('orders');
    ordersEl.innerHTML = '';
    g.orders.forEach((o, slot) => {
      const el = document.createElement('div');
      el.className = 'order';
      ordersEl.appendChild(el);
      state.cards.push(el);
      state.chains.push(Promise.resolve());
      state.landing.push([]);
      renderCard(slot, o, 0);
    });

    stage.innerHTML = pic ? '' : room();
    $('game').classList.toggle('picture', !!pic);
    if (pic) {
      backdrop.style.background = `linear-gradient(${pic.top} 50%, ${pic.bottom} 50%)`;
      backdropImg.src = pic.src;
    }
    g.lay.items.forEach((it, i) => {
      const d = document.createElement('div');
      d.className = 'item';
      d.dataset.id = it.id;
      d.dataset.rot = it.rot.toFixed(1);
      Object.assign(d.style, {
        left: ((it.x - it.s / 2) / geo.w) * 100 + '%',
        top: ((it.y - it.s * 0.62) / geo.h) * 100 + '%',
        width: (it.s / geo.w) * 100 + '%',
        height: (it.s / geo.h) * 100 + '%',
        zIndex: 10 + i,
        transform: `rotate(${it.rot.toFixed(1)}deg)`,
      });
      d.style.setProperty('--d', (0.15 + i * 0.025).toFixed(3) + 's');
      d.innerHTML = ITEMS[it.type].svg;
      stage.appendChild(d);
      state.itemEls[it.id] = d;
    });
    trayEl.classList.remove('danger');
    show('game');
  }

  /* ---------- order cards ---------- */
  function renderCard(slot, order, done) {
    const el = state.cards[slot];
    el.classList.remove('done');
    el.dataset.need = order.need;
    el.innerHTML = `<div class="order-icon">${ITEMS[order.type].svg}</div>
      <div class="order-count outlined">${done}/${order.need}</div>
      <div class="order-check"><svg viewBox="0 0 24 24"><path d="M5 12.5 L10 17 L19 7"/></svg></div>`;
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
  function nudge(el) {
    el.classList.remove('nudge'); el.offsetWidth; el.classList.add('nudge');
    sfx.blocked();
  }
  // take an item out of the room and return a flying copy at the same spot
  function lift(id) {
    const el = state.itemEls[id];
    const r = el.getBoundingClientRect();
    const w = (parseFloat(el.style.width) / 100) * stage.clientWidth;
    const t = document.createElement('div');
    t.className = 'tray-item';
    t.innerHTML = ITEMS[state.g.lay.items[id].type].svg;
    Object.assign(t.style, {
      left: r.left + r.width / 2 - w / 2 + 'px', top: r.top + r.height / 2 - w / 2 + 'px',
      width: w + 'px', height: w + 'px', transform: `rotate(${el.dataset.rot}deg)`,
    });
    fly.appendChild(t);
    el.remove();
    state.itemEls[id] = null;
    return t;
  }

  /* ---------- tray ---------- */
  function fitStage() {
    if (!state) return;
    const wrap = $('stageWrap').getBoundingClientRect(), { geo, pic } = state;
    if (!pic) {
      const w = Math.max(100, Math.min(wrap.width - 12, (wrap.height - 8) * (geo.w / geo.h)));
      Object.assign(stage.style, { width: w + 'px', height: w * (geo.h / geo.w) + 'px', top: '0px' });
      return;
    }
    // Picture room: the picture covers the screen (cropped at the sides if needed) and the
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
  function takeFromTray(type, count = Infinity) {
    const group = state.trayEls.filter((x) => x.type === type).slice(0, count);
    state.trayEls = state.trayEls.filter((x) => !group.includes(x));
    return group;
  }
  function popTrio(group) {
    const mid = group[1].el.getBoundingClientRect();
    group.forEach((g) => {
      g.el.classList.remove('moving');
      g.el.classList.add('pop');
      setTimeout(() => g.el.remove(), 320);
    });
    sparkles(mid.left + mid.width / 2, mid.top + mid.height / 2);
    sfx.match();
    setTimeout(() => { if (state) layoutTray(); }, 90);
  }

  /* ---------- tapping ---------- */
  // Taps are matched to items by their painted outline (the same one the rules use for
  // "covered"), so transparent corners of a picture never catch a tap.
  stage.addEventListener('pointerdown', (e) => {
    if (!state || state.g.over) return;
    const box = stage.getBoundingClientRect();
    const id = R.itemAt(state.g, ((e.clientX - box.left) / box.width) * state.geo.w, ((e.clientY - box.top) / box.height) * state.geo.h);
    if (id < 0) return;
    e.preventDefault();
    const el = state.itemEls[id];
    if (!R.isFree(state.g, id)) return nudge(el);
    const events = R.tap(state.g, id);
    if (events) play(events);
  });

  function play(events) {
    const s = state, g = s.g;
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
          if (ev.pulled) { // matching items waiting in the tray hop into the new order
            const group = takeFromTray(ev.order.type, ev.pulled);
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
          s.trayEls.splice(ev.index, 0, { type: g.lay.items[ev.id].type, el: t });
          t.offsetWidth; // commit start position
          t.classList.add('moving');
          t.style.transform = 'rotate(0deg)';
          layoutTray();
          break;
        }
        case 'trio': {
          const group = takeFromTray(ev.type);
          setTimeout(() => state === s && popTrio(group), 250);
          break;
        }
        case 'win':
          s.over = true;
          Promise.all(s.chains)
            .then(() => Promise.all(s.landing.flat()))
            .then(() => wait(350))
            .then(() => state === s && win());
          break;
        case 'lose':
          s.over = true;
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
    writeSave();
    sfx.win();
    confetti();
    const hasNext = n < LEVELS.length;
    openModal({
      title: 'All Tidy!', art: 'all-tidy',
      body: `<div class="big-stars">${[1, 2, 3].map((i) => starImg(i <= stars)).join('')}</div>
        ${hasNext ? 'The next room is unlocked!' : 'You tidied every room so far ♥<br>New rooms are on the way…'}`,
      buttons: [
        { label: 'Again', icon: 'restart', onClick: () => startLevel(n) },
        hasNext
          ? { label: 'Next Room', icon: 'play', main: true, onClick: () => startLevel(n + 1) }
          : { label: 'Rooms', icon: 'back', main: true, onClick: goHome },
      ],
    });
  }

  function lose() {
    sfx.lose();
    openModal({
      title: 'Tray is Full!', art: 'tray-full',
      body: `<img class="popup-heart" src="${UI('heart')}" alt="">No more room in the tray.<br>Let’s give it another go!`,
      buttons: [
        { label: 'Rooms', icon: 'back', onClick: goHome },
        { label: 'Try Again', icon: 'restart', main: true, onClick: () => startLevel(state.n) },
      ],
    });
  }

  function goHome() {
    closeModal();
    fly.innerHTML = '';
    state = null;
    renderHome();
    show('home');
  }

  /* ---------- modal & confetti ---------- */
  // art: a popup picture with its title drawn in ('all-tidy', 'tray-full'); otherwise a plain
  // panel with the title on a cloud. Buttons are round picture buttons with a label.
  function openModal({ title, body, buttons, art }) {
    $('popup').className = 'popup' + (art ? ' art art-' + art : '');
    $('popupTitle').textContent = title;
    $('popupBody').innerHTML = body;
    const box = $('popupButtons');
    box.innerHTML = '';
    for (const b of buttons) {
      const btn = document.createElement('button');
      btn.className = 'round-btn' + (b.main ? ' main' : '');
      btn.innerHTML = `<img src="${UI(b.icon)}" alt=""><span class="outlined">${b.label}</span>`;
      btn.addEventListener('click', () => { sfx.tap(); b.onClick(); });
      box.appendChild(btn);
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
})();
