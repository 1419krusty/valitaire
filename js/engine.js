/*
 * Klondike rules. No screen code in here.
 *
 * A card is a two-letter string, rank then suit: 'AS', 'TH', 'KD'.
 * A game is decided by its seed (the shuffle), how many cards are drawn at a
 * time, and the list of moves so far. Undo and loading a saved game both work
 * by playing the moves again from the start.
 *
 * Moves are short strings:
 *   'd'      draw from the deck, or turn the waste over when the deck is empty
 *   'wf'     waste to its foundation        'w3'   waste to column 3
 *   '2f'     column 2 to its foundation     'S4'   spade foundation to column 4
 *   '253'    column 2 to column 5, three cards
 * Columns are numbered 0 to 6 from the left. The last card of a pile is on top.
 */
(function (root) {
  'use strict';

  const SUITS = ['S', 'H', 'C', 'D'];
  const RANKS = 'A23456789TJQK';

  const suitOf = (card) => card[1];
  const rankOf = (card) => RANKS.indexOf(card[0]) + 1;          // ace 1, king 13
  const isRed = (card) => card[1] === 'H' || card[1] === 'D';
  const last = (pile) => pile[pile.length - 1];

  // Random numbers that are always the same for the same seed.
  function rngFrom(seed) {
    return function () {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Changing this changes what every seed deals, so js/deals.js would have to
  // be made again.
  function shuffled(seed) {
    const deck = [], rng = rngFrom(seed);
    SUITS.forEach((s) => { for (const r of RANKS) { deck.push(r + s); } });
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  function deal(seed, draw) {
    const deck = shuffled(seed), cols = [];
    for (let c = 0; c < 7; c++) {
      const down = deck.splice(0, c);
      cols.push({ down: down, up: deck.splice(0, 1) });
    }
    return { seed: seed, draw: draw, cols: cols, stock: deck, waste: [], found: { S: 0, H: 0, C: 0, D: 0 }, moves: [] };
  }

  const fitsFoundation = (g, card) => g.found[suitOf(card)] === rankOf(card) - 1;

  function fitsColumn(g, card, c) {
    const top = last(g.cols[c].up);
    return top ? isRed(top) !== isRed(card) && rankOf(top) === rankOf(card) + 1 : rankOf(card) === 13;
  }

  const isColumn = (ch) => ch >= '0' && ch <= '6' && ch.length === 1;

  // The cards a move picks up, lowest in the pile first, or null.
  function lifted(g, move) {
    const from = move[0];
    if (from === 'w') { return g.waste.length ? [last(g.waste)] : null; }
    if (SUITS.indexOf(from) >= 0) { return g.found[from] ? [RANKS[g.found[from] - 1] + from] : null; }
    if (!isColumn(from)) { return null; }
    const up = g.cols[+from].up, n = move[1] === 'f' ? 1 : +move.slice(2);
    return n >= 1 && n <= up.length ? up.slice(up.length - n) : null;
  }

  function legal(g, move) {
    if (move === 'd') { return g.stock.length + g.waste.length > 0; }
    const cards = typeof move === 'string' && move.length > 1 ? lifted(g, move) : null;
    if (!cards) { return false; }
    const from = move[0], to = move[1];
    if (to === 'f') { return move.length === 2 && SUITS.indexOf(from) < 0 && fitsFoundation(g, cards[0]); }
    if (!isColumn(to) || to === from || (!isColumn(from) && move.length !== 2)) { return false; }
    return fitsColumn(g, cards[0], +to);
  }

  function play(g, move) {
    if (!legal(g, move)) { throw new Error('Illegal move: ' + move); }
    if (move === 'd') {
      if (g.stock.length) {
        for (let i = 0; i < g.draw && g.stock.length; i++) { g.waste.push(g.stock.pop()); }
      } else {
        g.stock = g.waste.reverse();
        g.waste = [];
      }
    } else {
      const cards = lifted(g, move), from = move[0], to = move[1];
      if (from === 'w') {
        g.waste.pop();
      } else if (isColumn(from)) {
        const col = g.cols[+from];
        col.up.length -= cards.length;
        if (!col.up.length && col.down.length) { col.up.push(col.down.pop()); }
      } else {
        g.found[from]--;
      }
      if (to === 'f') { g.found[suitOf(cards[0])]++; } else { g.cols[+to].up.push(...cards); }
    }
    g.moves.push(move);
    return g;
  }

  // Plays a list of moves on a fresh deal. Null if they do not all fit.
  function replay(seed, draw, moves) {
    try { return moves.reduce(play, deal(seed, draw)); } catch (e) { return null; }
  }

  const undo = (g) => g.moves.length ? replay(g.seed, g.draw, g.moves.slice(0, -1)) : g;

  const won = (g) => SUITS.every((s) => g.found[s] === 13);

  // Whether the rest plays itself. With every column face up, the lowest card
  // left is always free, or in the deck. Drawing three can hide it in the deck.
  function canFinish(g) {
    return !won(g) && g.cols.every((c) => !c.down.length) &&
      (g.draw === 1 || g.stock.length + g.waste.length === 0);
  }

  // The next move towards the foundations, once canFinish() is true.
  function finishMove(g) {
    return ['w', '0', '1', '2', '3', '4', '5', '6'].map((p) => p + 'f').find((m) => legal(g, m)) || 'd';
  }

  // Where a tapped card should go, or null. `from` is 'w' or a column.
  function bestMove(g, from, count) {
    if (count === 1 && legal(g, from + 'f')) { return from + 'f'; }
    const targets = [0, 1, 2, 3, 4, 5, 6].filter((c) => legal(g, from + c + (from === 'w' ? '' : count)));
    // A king already at the bottom of its column has nothing to gain.
    if (!targets.length || (from !== 'w' && idleKing(g, +from, count))) { return null; }
    return from + targets[0] + (from === 'w' ? '' : count);
  }

  function idleKing(g, c, count) {
    const col = g.cols[c];
    return !col.down.length && count === col.up.length && rankOf(col.up[0]) === 13;
  }

  // Safe to put up: no smaller card of the other color could still need it.
  function safeUp(g, card) {
    const others = isRed(card) ? ['S', 'C'] : ['H', 'D'];
    return rankOf(card) <= 2 || others.every((s) => g.found[s] >= rankOf(card) - 1);
  }

  // Something helpful to do, or null. Every hint makes real progress, so
  // following hints never goes round in circles.
  function hint(g) {
    const cols = [0, 1, 2, 3, 4, 5, 6];
    const upMoves = ['w'].concat(cols).map((p) => p + 'f').filter((m) => legal(g, m));
    const safe = upMoves.find((m) => safeUp(g, lifted(g, m)[0]));
    if (safe) { return safe; }

    // Turn over a hidden card, from the deepest column first.
    const whole = cols.filter((c) => g.cols[c].up.length).map((c) => bestColumnMove(g, c, g.cols[c].up.length)).filter(Boolean);
    const turns = whole.filter((m) => g.cols[+m[0]].down.length)
      .sort((a, b) => g.cols[+b[0]].down.length - g.cols[+a[0]].down.length);
    if (turns.length) { return turns[0]; }
    const uncovers = upMoves.find((m) => m[0] !== 'w' && g.cols[+m[0]].up.length === 1);
    if (uncovers) { return uncovers; }

    // Empty a column if a king is waiting for one.
    const kingWaiting = (g.waste.length && rankOf(last(g.waste)) === 13) ||
      g.cols.some((c) => c.down.length && c.up.length && rankOf(c.up[0]) === 13);
    if (whole.length && kingWaiting) { return whole[0]; }

    if (wasteMove(g)) { return wasteMove(g); }
    if (upMoves.length) { return upMoves[0]; }

    // Move part of a run to free the card above it for the foundation. The card has
    // to go up straight after, by the line above, or two runs could swap forever.
    for (const c of cols) {
      const up = g.cols[c].up;
      for (let i = 1; i < up.length; i++) {
        const m = fitsFoundation(g, up[i - 1]) ? bestColumnMove(g, c, up.length - i) : null;
        if (m) { return m; }
      }
    }

    return deckHelps(g) ? 'd' : null;
  }

  function bestColumnMove(g, c, count) {
    if (idleKing(g, c, count)) { return null; }
    return [0, 1, 2, 3, 4, 5, 6].map((t) => '' + c + t + count).find((m) => legal(g, m)) || null;
  }

  const wasteMove = (g) => bestMove(g, 'w', 1);

  // Whether drawing will ever turn up a card that can be used as things stand.
  function deckHelps(g) {
    const n = g.stock.length + g.waste.length;
    const h = { cols: g.cols, found: g.found, draw: g.draw, stock: g.stock.slice(), waste: g.waste.slice(), moves: [] };
    for (let i = 0; n && i < 2 * n + 4; i++) {
      play(h, 'd');
      if (wasteMove(h)) { return true; }
    }
    return false;
  }

  root.Klondike = {
    SUITS, RANKS, suitOf, rankOf, isRed, rngFrom, shuffled, deal, lifted, legal, play, replay, undo, won,
    canFinish, finishMove, bestMove, hint
  };
})(this);
