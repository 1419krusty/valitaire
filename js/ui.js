/*
 * The screen: draws the game, handles taps and drags, and saves after every
 * move. There is one element per card for the whole visit. After each move,
 * layout() works out where every card belongs and the browser glides it there.
 */
(function (root) {
  'use strict';
  const K = root.Klondike, P = root.Personal, DEALS = root.WinnableDeals;

  const GLIDE = 240;           // a little longer than .card's transition in style.css
  const DEAL_STEP = 22;        // between cards when dealing
  const FINISH_STEP = 110;     // between cards when finishing by itself
  const DRAG_AFTER = 7;        // pixels a finger moves before a tap becomes a drag
  const DOUBLE_TAP = 300;      // a second tap this soon, in the same spot, is ignored
  const SHAPE = 1.45;          // a card's height for its width; style.css matches

  // Other games live at the same web address, so every name starts with ours.
  const KEYS = { game: 'valitaire-game', stats: 'valitaire-stats', settings: 'valitaire-settings', played: 'valitaire-played', ending: 'valitaire-ending' };

  // Drawn rather than typed, because iOS can turn suit characters into emoji.
  const SUIT_PATHS = {
    S: 'M50 4C40 24 8 40 8 62c0 14 10 22 21 22 7 0 13-3 17-8-1 9-5 15-12 20h32c-7-5-11-11-12-20 4 5 10 8 17 8 11 0 21-8 21-22C92 40 60 24 50 4z',
    H: 'M50 94C40 78 6 58 6 32 6 17 17 8 29 8c10 0 17 6 21 15C54 14 61 8 71 8c12 0 23 9 23 24 0 26-34 46-44 62z',
    C: 'M50 5c-12 0-21 9-21 20 0 7 3 12 7 16-3-1-6-2-9-2C15 39 6 48 6 60s9 21 21 21c8 0 15-4 19-11-1 11-5 20-13 26h34c-8-6-12-15-13-26 4 7 11 11 19 11 12 0 21-9 21-21s-9-21-21-21c-3 0-6 1-9 2 4-4 7-9 7-16C71 14 62 5 50 5z',
    D: 'M50 3C42 20 26 38 12 50c14 12 30 30 38 47 8-17 24-35 38-47C74 38 58 20 50 3z'
  };

  const el = (id) => document.getElementById(id);
  const board = el('board'), sheet = el('sheet');
  const still = root.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let game = null;
  let counted = false;         // whether this win is already in the stats
  let stats, settings;
  let finishing = null;        // timer while the game plays itself out
  let settling = null;         // timer until gliding cards lie flat again
  let busyUntil = 0;           // no taps while dealing
  let size = null;             // measurements from the last layout
  let drag = null;
  let party = null;            // the ending, while it is on the screen
  const backImage = new Image();
  let lastTap = { at: 0, x: 0, y: 0 };
  const cards = {};            // card -> { el, x, y, z, down }
  const places = {};           // card -> { pile, count }: where it is, and how many cards it lifts
  const slots = {};

  /* ---- Saving ---- */

  function read(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* play on unsaved */ }
  }
  function save() { write(KEYS.game, { seed: game.seed, draw: game.draw, moves: game.moves, counted: counted }); }

  function load() {
    const s = read(KEYS.game, null);
    if (!s || !Array.isArray(s.moves) || typeof s.seed !== 'number' || (s.draw !== 1 && s.draw !== 3)) { return false; }
    game = K.replay(s.seed, s.draw, s.moves);
    counted = !!s.counted;
    return !!game;
  }

  /* ---- Making the elements ---- */

  const suitSvg = (suit, cls) => '<svg class="' + cls + '" viewBox="0 0 100 100"><path fill="currentColor" d="' + SUIT_PATHS[suit] + '"/></svg>';

  function build() {
    Object.keys(P.colors).forEach((name) => document.documentElement.style.setProperty(name, P.colors[name]));
    el('title').textContent = P.title;
    backImage.src = 'data:image/svg+xml,' + encodeURIComponent(P.cardBack);
    const back = 'url("' + backImage.src + '")';

    K.SUITS.concat(['w', 'd', '0', '1', '2', '3', '4', '5', '6']).forEach((pile) => {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.dataset.pile = pile;
      if (K.SUITS.includes(pile)) { slot.innerHTML = suitSvg(pile, ''); }
      if (pile === 'd') { slot.innerHTML = '<svg viewBox="0 0 100 100"><path d="M82 50a32 32 0 1 1-10-23M74 6v24H50" fill="none" stroke="#fff" stroke-width="10"/></svg>'; }
      if (pile === 'w') { slot.style.visibility = 'hidden'; }
      board.appendChild(slot);
      slots[pile] = slot;
    });

    K.shuffled(1).forEach((card) => {
      const e = document.createElement('div'), suit = K.suitOf(card);
      e.className = 'card down';
      e.dataset.card = card;
      e.innerHTML = '<div class="side back"></div><div class="side front ' + (K.isRed(card) ? 'red' : 'black') + '"><div class="rank' + (card[0] === 'T' ? ' ten' : '') + '">' +
        (card[0] === 'T' ? '10' : card[0]) + '</div>' + suitSvg(suit, 'small') + suitSvg(suit, 'large') + '</div>';
      e.firstChild.style.backgroundImage = back;
      board.appendChild(e);
      cards[card] = { el: e, x: 0, y: 0, z: 0, down: true };
    });
  }

  /* ---- Where everything goes ---- */

  function measure() {
    const gap = 4, height = board.clientHeight;
    // The second limit keeps cards from getting too tall on wide screens.
    const w = Math.floor(Math.min((board.clientWidth - 8 * gap) / 7, height / 9));
    const h = w * SHAPE, left = (board.clientWidth - 7 * w - 6 * gap) / 2;
    size = { w: w, h: h, height: height, top: 4, x: (c) => left + c * (w + gap) };
    size.cols = size.top + h + Math.round(h * 0.22);
    board.style.setProperty('--w', w + 'px');
    K.SUITS.forEach((s, i) => put(slots[s], size.x(i), size.top));
    put(slots.w, size.x(5), size.top);
    put(slots.d, size.x(6), size.top);
    for (let c = 0; c < 7; c++) { put(slots[c], size.x(c), size.cols); }
  }

  function put(e, x, y) { e.style.transform = 'translate(' + x + 'px,' + y + 'px)'; }

  // Spots for every card. Long columns are squeezed to stay on the screen.
  function spots() {
    const out = [], add = (card, x, y, down, pile, count) => out.push({ card, x, y, down, pile, count });
    K.SUITS.forEach((s, i) => {
      for (let r = 0; r < game.found[s]; r++) { add(K.RANKS[r] + s, size.x(i), size.top, false, s, 1); }
    });
    game.stock.forEach((card) => add(card, size.x(6), size.top, true, 'd', 1));
    // The last three of the waste are fanned out, with the top card on the right.
    game.waste.forEach((card, i) => {
      const under = Math.min(game.waste.length - 1 - i, 2);
      add(card, size.x(5) - under * size.w * 0.42, size.top, false, 'w', 1);
    });
    game.cols.forEach((col, c) => {
      const steps = col.down.map(() => size.h * 0.15).concat(col.up.slice(1).map(() => size.h * 0.42));
      const wanted = steps.reduce((a, b) => a + b, 0), room = size.height - size.cols - size.h - 6;
      const squeeze = Math.min(1, room / (wanted || 1));
      let y = size.cols;
      col.down.concat(col.up).forEach((card, i) => {
        add(card, size.x(c), y, i < col.down.length, '' + c, col.down.length + col.up.length - i);
        y += (steps[i] || 0) * squeeze;
      });
    });
    return out;
  }

  function layout(stagger) {
    const moved = [];
    spots().forEach((s, i) => {
      const c = cards[s.card], z = i + 1;
      places[s.card] = { pile: s.pile, count: s.count };
      if (c.down !== s.down) {
        c.el.classList.toggle('down', s.down);
        c.el.classList.remove('turning');
        void c.el.offsetWidth;                 // so the animation starts again
        c.el.classList.add('turning');
        c.down = s.down;
      }
      const moves = c.x !== s.x || c.y !== s.y || c.el.classList.contains('held');
      Object.assign(c, { x: s.x, y: s.y, z: z });
      c.el.classList.remove('held');
      c.el.style.transitionDelay = stagger && moves ? moved.length * DEAL_STEP + 'ms' : '';
      c.el.style.zIndex = moves ? 100 + z : z;       // travels above the rest
      put(c.el, s.x, s.y);
      if (moves) { moved.push(c); }
    });
    clearTimeout(settling);
    const wait = GLIDE + (stagger ? moved.length * DEAL_STEP : 0);
    settling = setTimeout(() => {
      Object.values(cards).forEach((c) => {
        if (!c.el.classList.contains('held')) { c.el.style.zIndex = c.z; }
        c.el.style.transitionDelay = '';
      });
    }, wait);
    return wait;
  }

  function refresh() {
    layout();
    el('undo').disabled = !game.moves.length || K.won(game);
    el('finish').hidden = finishing !== null || !K.canFinish(game);
  }

  /* ---- Playing ---- */

  function move(m) {
    unhint();
    K.play(game, m);
    if (K.won(game) && !counted) {
      counted = true;
      stats.won++;
      stats.streak++;
      write(KEYS.stats, stats);
      write(KEYS.ending, (read(KEYS.ending, 0) + 1) % P.endings.length);
    }
    save();
    refresh();
    if (K.won(game)) { stopFinishing(); setTimeout(() => celebrate(false), GLIDE); }
  }

  // Winnable deals only, and none twice until all have been played.
  function nextSeed() {
    let played = read(KEYS.played, []);
    let left = DEALS.filter((s) => !played.includes(s));
    if (!left.length) { played = []; left = DEALS; }
    const seed = left[root.crypto.getRandomValues(new Uint32Array(1))[0] % left.length];
    write(KEYS.played, played.concat(seed));
    return seed;
  }

  function start(seed) {
    stopFinishing();
    unhint();
    closeSheet();
    endParty();
    game = K.deal(seed, settings.draw);
    counted = false;
    save();
    // Gather every card on the deck, then send them out.
    Object.values(cards).forEach((c) => {
      c.el.classList.add('jump', 'down');
      c.down = true;
      c.x = size.x(6);
      c.y = size.top;
      c.el.style.transitionDelay = '';
      put(c.el, c.x, c.y);
    });
    void board.offsetWidth;
    Object.values(cards).forEach((c) => c.el.classList.remove('jump'));
    const wait = layout(true);
    refreshButtons();
    busyUntil = Date.now() + (still ? 0 : wait - GLIDE);
  }

  function refreshButtons() {
    el('undo').disabled = !game.moves.length;
    el('finish').hidden = true;
  }

  function stopFinishing() { clearInterval(finishing); finishing = null; }

  /* ---- Hints ---- */

  function glow(e) { e.classList.add('glow'); }
  let glowing = null;
  function unhint() {
    clearTimeout(glowing);
    document.querySelectorAll('.glow').forEach((e) => e.classList.remove('glow'));
  }

  function topOf(pile) {
    const all = pile === 'd' ? game.stock : pile === 'w' ? game.waste : K.SUITS.includes(pile)
      ? (game.found[pile] ? [K.RANKS[game.found[pile] - 1] + pile] : []) : game.cols[pile].up;
    return all.length ? cards[all[all.length - 1]].el : slots[pile];
  }

  function showHint() {
    unhint();
    const m = K.hint(game);
    if (!m) {
      ask('I can\u2019t see a helpful move', 'You could undo a few moves and try another way.',
        [['Undo', 'undo'], ['Restart This Deal', 'again', true], ['Keep Looking', 'close', true]]);
      return;
    }
    if (m === 'd') {
      glow(topOf('d'));
    } else {
      const lifted = K.lifted(game, m);
      lifted.forEach((card) => glow(cards[card].el));
      glow(topOf(m[1] === 'f' ? K.suitOf(lifted[0]) : m[1]));
    }
    glowing = setTimeout(unhint, 1700);
  }

  /* ---- Menu, questions and winning ---- */

  function openSheet(html, cls) {
    sheet.className = cls || '';
    sheet.innerHTML = '<div class="panel">' + html + '</div>';
    sheet.hidden = false;
  }
  function closeSheet() { sheet.hidden = true; sheet.innerHTML = ''; }

  const choice = (label, action, plain) => '<button class="choice' + (plain ? ' plain' : '') + '" data-do="' + action + '">' + label + '</button>';

  function ask(head, text, choices) {
    openSheet('<h1>' + head + '</h1><p>' + text + '</p>' + choices.map((c) => choice(c[0], c[1], c[2])).join(''));
  }

  const statsHtml = () => '<div class="stats"><div><b>' + stats.won + '</b>Games won</div><div><b>' + stats.streak + '</b>In a row</div></div>';

  function menu() {
    const pick = (n) => '<button data-do="draw' + n + '"' + (settings.draw === n ? ' class="on"' : '') + '>Draw ' + n + '</button>';
    openSheet('<h1>' + P.title + '</h1>' + statsHtml() + '<div class="pick">' + pick(1) + pick(3) + '</div>' +
      (settings.draw !== game.draw ? '<p>Starts with your next game.</p>' : '') +
      choice('Restart This Deal', 'askAgain', true) + choice('Done', 'close'));
  }

  function setDraw(n) {
    settings.draw = n;
    write(KEYS.settings, settings);
    // Nothing played yet, so there is no need to wait.
    if (!game.moves.length) { game = K.deal(game.seed, n); save(); }
    menu();
  }

  // The show and the winning words (see js/party.js), with the stats below.
  // Each win moves on to the next ending, and reopening the game keeps it.
  // `instant` shows just the words, as when the game is opened after a win.
  function celebrate(instant) {
    if (!K.won(game)) { return; }
    endParty();
    openSheet(statsHtml() + choice('Play Again', 'deal'), 'won');
    const ending = P.endings[read(KEYS.ending, 0)] || P.endings[0];
    const box = board.getBoundingClientRect(), panel = sheet.firstChild.getBoundingClientRect();
    party = root.Party.play({
      show: ending.show, lines: ending.words,
      area: { left: box.left + box.width * 0.04, top: box.top - 10, width: box.width * 0.92, height: panel.top - box.top - 6 },
      piles: K.SUITS.map((s, i) => ({ x: box.left + size.x(i), y: box.top + size.top, suit: s })),
      cardWidth: size.w, paths: SUIT_PATHS, back: backImage,
      instant: instant || still,
      onWords: () => sheet.classList.add('ready')
    });
    board.classList.add('empty');              // the canvas draws the cards from here on
  }

  function endParty() {
    if (party) { party.stop(); }
    party = null;
    board.classList.remove('empty');
  }

  const actions = {
    new: () => {
      if (!game.moves.length || K.won(game)) { start(nextSeed()); return; }
      ask('Start a new game?', stats.streak ? 'Leaving this one ends your streak of ' + stats.streak + '.' : 'You\u2019ll leave this one unfinished.',
        [['Keep Playing', 'close'], ['New Game', 'leave', true]]);
    },
    leave: () => { stats.streak = 0; write(KEYS.stats, stats); start(nextSeed()); },
    deal: () => start(nextSeed()),
    undo: () => { stopFinishing(); unhint(); closeSheet(); game = K.undo(game); save(); refresh(); },
    hint: showHint,
    menu: menu,
    draw1: () => setDraw(1),
    draw3: () => setDraw(3),
    askAgain: () => {
      if (!game.moves.length) { closeSheet(); return; }
      ask('Start this deal over?', 'The same cards, from the beginning.', [['Keep Playing', 'close'], ['Start Over', 'again', true]]);
    },
    again: () => start(game.seed),
    close: closeSheet,
    finish: () => {
      if (finishing !== null || !K.canFinish(game)) { return; }
      finishing = setInterval(() => move(K.finishMove(game)), FINISH_STEP);
      refresh();
    }
  };

  document.addEventListener('click', (e) => {
    const button = e.target.closest('[data-do]');
    if (!button || button.disabled) { return; }
    const action = button.dataset.do;
    // Once it is finishing or won, the bar waits for the win screen.
    if (finishing !== null || (K.won(game) && !sheet.classList.contains('ready'))) { return; }
    if (Date.now() < busyUntil && !button.closest('#sheet')) { return; }
    actions[action]();
  });

  /* ---- Taps and drags ---- */

  function shake(pile, count) {
    const up = pile === 'w' ? game.waste.slice(-1) : game.cols[pile].up.slice(-count);
    up.forEach((card) => {
      const e = cards[card].el;
      e.classList.remove('turning', 'shake');
      void e.offsetWidth;
      e.classList.add('shake');
      setTimeout(() => e.classList.remove('shake'), 320);
    });
  }

  function tapped(pile, card, count, x, y) {
    if (pile === 'd') {
      if (K.legal(game, 'd')) { move('d'); }
      return;
    }
    if (!card || K.SUITS.includes(pile) || cards[card].down) { return; }
    // The second half of a double tap would hit whatever was underneath.
    if (Date.now() - lastTap.at < DOUBLE_TAP && Math.hypot(x - lastTap.x, y - lastTap.y) < 30) { return; }
    const m = K.bestMove(game, pile, count);
    if (!m) { shake(pile, count); return; }
    lastTap = { at: Date.now(), x: x, y: y };
    move(m);
  }

  // The cards a finger on `card` would pick up.
  function grab(pile, card, count) {
    if (!card || pile === 'd' || cards[card].down) { return []; }
    if (pile === 'w' || K.SUITS.includes(pile)) { return [card]; }
    return game.cols[pile].up.slice(-count);
  }

  // Of the piles the held cards could go to, the one they cover most.
  function dropMove() {
    const lead = cards[drag.cards[0]], x = lead.x + drag.dx, y = lead.y + drag.dy;
    let best = null, most = 0;
    const consider = (m, left, top, height) => {
      if (!K.legal(game, m)) { return; }
      const wide = Math.min(x, left) + size.w - Math.max(x, left);
      const tall = Math.min(y + size.h, top + height) - Math.max(y, top);
      if (wide > 0 && tall > 0 && wide * tall > most) { most = wide * tall; best = m; }
    };
    const column = drag.pile >= '0' && drag.pile <= '6';
    if (drag.cards.length === 1) {
      consider(drag.pile + 'f', size.x(K.SUITS.indexOf(K.suitOf(drag.cards[0]))), size.top, size.h);
    }
    for (let c = 0; c < 7; c++) {
      const up = game.cols[c].up, end = up.length ? cards[up[up.length - 1]].y : size.cols;
      consider(drag.pile + c + (column ? drag.cards.length : ''), size.x(c), size.cols, end + size.h * 1.5 - size.cols);
    }
    return best;
  }

  // What belongs at a point on the screen. This goes by where cards are headed,
  // since a quick tap on the deck can land on a card that is still leaving it.
  function under(clientX, clientY) {
    const box = board.getBoundingClientRect(), x = clientX - box.left, y = clientY - box.top;
    const inside = (left, top) => x >= left - 2 && x < left + size.w + 2 && y >= top && y < top + size.h;
    let card = null;
    Object.keys(cards).forEach((k) => {
      if (inside(cards[k].x, cards[k].y) && (!card || cards[k].z > cards[card].z)) { card = k; }
    });
    if (card) { return { pile: places[card].pile, card: card }; }
    return inside(size.x(6), size.top) ? { pile: 'd', card: null } : null;
  }

  board.addEventListener('pointerdown', (e) => {
    if (drag || finishing !== null || !sheet.hidden || K.won(game) || Date.now() < busyUntil || e.button > 0) { return; }
    const hit = under(e.clientX, e.clientY);
    if (!hit) { return; }
    const pile = hit.pile;
    let card = hit.card;
    // Anywhere on the fanned waste means its top card.
    if (pile === 'w') { card = game.waste[game.waste.length - 1] || null; }
    const count = card ? places[card].count : 0;
    drag = { id: e.pointerId, pile, card, count, x: e.clientX, y: e.clientY, dx: 0, dy: 0, cards: grab(pile, card, count), moving: false };
    try { board.setPointerCapture(e.pointerId); } catch (err) { /* still works without */ }
  });

  board.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) { return; }
    drag.dx = e.clientX - drag.x;
    drag.dy = e.clientY - drag.y;
    if (!drag.moving) {
      if (Math.hypot(drag.dx, drag.dy) < DRAG_AFTER) { return; }
      drag.moving = true;
      unhint();
      drag.cards.forEach((card, i) => {
        cards[card].el.classList.add('held');
        cards[card].el.style.zIndex = 400 + i;
      });
    }
    drag.cards.forEach((card) => put(cards[card].el, cards[card].x + drag.dx, cards[card].y + drag.dy));
  });

  function letGo(e, cancelled) {
    if (!drag || e.pointerId !== drag.id) { return; }
    const d = drag;
    // A finger often slides a little on the deck, and nothing there can be dragged.
    const tap = !d.moving || (!d.cards.length && d.pile === 'd');
    const m = !cancelled && d.moving && d.cards.length ? dropMove() : null;
    drag = null;
    if (m) { move(m); return; }
    if (tap && !cancelled) { tapped(d.pile, d.card, d.count, e.clientX, e.clientY); return; }
    refresh();
  }
  board.addEventListener('pointerup', (e) => letGo(e, false));
  board.addEventListener('pointercancel', (e) => letGo(e, true));

  // Stops the page from bouncing, zooming or showing the long-press menu.
  document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());

  /* ---- Start ---- */

  // Puts cards in place without gliding there.
  function snap(place) {
    Object.values(cards).forEach((c) => c.el.classList.add('jump'));
    place();
    void board.offsetWidth;
    Object.values(cards).forEach((c) => c.el.classList.remove('jump', 'turning'));
  }

  function fit() {
    if (!board.clientWidth || !board.clientHeight) { return; }
    measure();
    if (drag) { return; }
    snap(refresh);
    const body = document.body.getBoundingClientRect();
    if (party && (party.width !== body.width || party.height !== body.height)) { celebrate(true); }
  }
  root.addEventListener('resize', fit);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { fit(); } });

  stats = Object.assign({ won: 0, streak: 0 }, read(KEYS.stats, {}));
  settings = Object.assign({ draw: 1 }, read(KEYS.settings, {}));
  build();
  measure();
  if (load()) {
    snap(refresh);
    if (K.won(game)) { celebrate(true); }
  } else {
    start(nextSeed());
  }

  // Skipped while working on the game, so changes show up straight away.
  if ('serviceWorker' in navigator && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* still playable online */ });
  }
})(this);
