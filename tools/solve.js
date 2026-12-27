/*
 * Finds deals that can be won, for js/deals.js. The game does not load this.
 * To make the list again, run from the project folder:
 *   jsc js/engine.js tools/solve.js tools/make-deals.js > js/deals.js
 *
 * It looks for a win drawing three cards at a time. Such a deal can also be won
 * drawing one, since three single draws leave the same card on the waste.
 */
(function (root) {
  'use strict';
  const K = root.Klondike;

  // Every useful place the deck can stop, with how many draws it takes.
  function stops(n, pos, draw) {
    const out = [], seen = {};
    let at = pos, draws = 0;
    for (;;) {
      if (seen[at]) { return out; }
      seen[at] = true;
      if (at > 0) { out.push({ at: at, draws: draws }); }
      if (at >= n) { if (!n) { return out; } at = 0; } else { at = Math.min(n, at + draw); }
      draws++;
    }
  }

  // Promising moves first. Each is a list of engine moves.
  function options(g) {
    const list = [], add = (score, moves) => list.push({ score: score, moves: moves });
    const min = Math.min(g.found.S, g.found.C), minRed = Math.min(g.found.H, g.found.D);
    const safe = (card) => K.rankOf(card) <= 2 || (K.isRed(card) ? min : minRed) >= K.rankOf(card) - 1;

    for (let c = 0; c < 7; c++) {
      const col = g.cols[c], up = col.up;
      if (!up.length) { continue; }
      if (K.legal(g, c + 'f')) {
        if (safe(up[up.length - 1])) { return [{ moves: [c + 'f'] }]; }
        add(up.length === 1 && col.down.length ? 90 : 50, [c + 'f']);
      }
      for (let n = 1; n <= up.length; n++) {
        const all = n === up.length;
        if (all && !col.down.length && K.rankOf(up[0]) === 13) { continue; }
        // Splitting a run only helps if it frees a card for the foundation.
        const frees = !all && g.found[K.suitOf(up[up.length - n - 1])] === K.rankOf(up[up.length - n - 1]) - 1;
        if (!all && !frees) { continue; }
        let usedEmpty = false;
        for (let t = 0; t < 7; t++) {
          const m = '' + c + t + n;
          if (!K.legal(g, m)) { continue; }
          if (!g.cols[t].up.length) { if (usedEmpty) { continue; } usedEmpty = true; }
          add(all ? (col.down.length ? 80 + col.down.length : 20) : 40, [m]);
        }
      }
    }

    const talon = g.waste.concat(g.stock.slice().reverse());
    const h = { cols: g.cols, found: g.found, waste: null };
    stops(talon.length, g.waste.length, g.draw).forEach((s) => {
      h.waste = [talon[s.at - 1]];
      const draws = new Array(s.draws).fill('d');
      let usedEmpty = false;
      if (K.legal(h, 'wf')) { add((safe(h.waste[0]) ? 85 : 55) - s.draws * 0.5, draws.concat('wf')); }
      for (let t = 0; t < 7; t++) {
        if (!K.legal(h, 'w' + t)) { continue; }
        if (!g.cols[t].up.length) { if (usedEmpty) { continue; } usedEmpty = true; }
        add((K.rankOf(h.waste[0]) === 13 ? 70 : 60) - s.draws * 0.5, draws.concat('w' + t));
      }
    });
    return list.sort((a, b) => b.score - a.score);
  }

  function key(g) {
    return g.cols.map((c) => c.down.length + ':' + c.up.join('')).sort().join('|') + '/' +
      g.waste.length + '/' + g.stock.length + g.waste.join('') + g.stock.join('');
  }

  const copy = (g) => ({
    seed: g.seed, draw: g.draw, cols: g.cols.map((c) => ({ down: c.down.slice(), up: c.up.slice() })),
    stock: g.stock.slice(), waste: g.waste.slice(), found: Object.assign({}, g.found), moves: g.moves.slice()
  });

  // A winning list of moves drawing three, or null if none turned up in time.
  function solve(seed, limit) {
    const seen = new Set(), stack = [K.deal(seed, 3)];
    while (stack.length && seen.size < limit) {
      const g = stack.pop();
      if (K.won(g)) { return g.moves; }
      const k = key(g);
      if (seen.has(k)) { continue; }
      seen.add(k);
      options(g).reverse().forEach((o) => { stack.push(o.moves.reduce(K.play, copy(g))); });
    }
    return null;
  }

  // The same solution, drawing one card at a time.
  function drawingOne(seed, moves) {
    const g = K.deal(seed, 3), out = [];
    moves.forEach((m) => {
      const times = m === 'd' && g.stock.length ? Math.min(3, g.stock.length) : 1;
      for (let i = 0; i < times; i++) { out.push(m); }
      K.play(g, m);
    });
    return out;
  }

  // Plays the solution through the real rules, both ways.
  function proven(seed, moves) {
    const three = K.replay(seed, 3, moves), one = K.replay(seed, 1, drawingOne(seed, moves));
    return !!three && !!one && K.won(three) && K.won(one);
  }

  root.Solver = { solve, proven };
})(this);
