/* Run from the project folder: tests/run.sh */
const K = this.Klondike;
let passed = 0, failed = 0;
function eq(got, want, what) {
  if (JSON.stringify(got) === JSON.stringify(want)) { passed++; return; }
  failed++; print('FAIL ' + what + '\n  got  ' + JSON.stringify(got) + '\n  want ' + JSON.stringify(want));
}
// A made-up position. cols: 'down cards|up cards', separated by spaces.
function table(cols, more) {
  const g = { seed: 1, draw: 1, stock: [], waste: [], found: { S: 0, H: 0, C: 0, D: 0 }, moves: [] };
  const cards = (s) => s ? s.trim().split(' ').filter(Boolean) : [];
  g.cols = [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const parts = (cols[i] || '|').split('|');
    return { down: cards(parts[0]), up: cards(parts[1]) };
  });
  return Object.assign(g, more);
}
const ok = (g, m, want, what) => eq(K.legal(g, m), want, what);

// Dealing
let g = K.deal(5, 1);
eq(g.cols.map((c) => [c.down.length, c.up.length]), [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1]], 'columns');
eq([g.stock.length, g.waste.length], [24, 0], 'deck');
eq(K.shuffled(5), K.shuffled(5), 'a seed always deals the same');
eq(K.shuffled(5).join() === K.shuffled(6).join(), false, 'seeds differ');

// Columns
g = table(['|8S', '|9H', '|9S', '|TC 9D', '', '3C|KH QS', '|KD'], { waste: ['2S', 'KC'] });
ok(g, '011', true, 'black 8 on red 9');
ok(g, '021', false, 'black 8 on black 9');
ok(g, '101', false, 'red 9 on black 8');
ok(g, '041', false, 'only a king fills an empty column');
ok(g, '542', true, 'king and its run fill an empty column');
ok(g, '561', true, 'part of a run moves');
ok(g, '562', false, 'king on a king');
ok(g, '543', false, 'more cards than are face up');
ok(g, '540', false, 'no cards');
ok(g, 'w4', true, 'king from the waste to an empty column');
ok(g, 'w6', false, 'king from the waste onto a king');
ok(g, '001', false, 'a column onto itself');
ok(g, '9f', false, 'no such column');
ok(g, 'w', false, 'half a move');
K.play(g, '542');
eq([g.cols[5], g.cols[4].up], [{ down: [], up: ['3C'] }, ['KH', 'QS']], 'the hidden card turns over');

// Foundations
g = table(['|AS', '|3S', '|2S', '|3H'], { waste: ['AH'] });
ok(g, '2f', false, 'a two needs its ace');
K.play(g, '0f'); K.play(g, '2f');
eq(g.found.S, 2, 'ace then two');
ok(g, 'S3', true, 'a card can come back down');
ok(g, 'S1', false, 'but only where it fits');
ok(g, 'Sf', false, 'foundation to foundation');
ok(g, 'H0', false, 'nothing on that foundation');
K.play(g, 'S3');
eq([g.found.S, g.cols[3].up], [1, ['3H', '2S']], 'after coming back down');
let threw = false;
try { K.play(g, '1f'); } catch (e) { threw = true; }
eq(threw, true, 'illegal moves are refused');

// The deck
g = K.deal(5, 1);
const deck = g.stock.slice();
K.play(g, 'd');
eq([g.waste, g.stock.length], [[deck[23]], 23], 'draw one');
for (let i = 0; i < 23; i++) { K.play(g, 'd'); }
eq(g.stock.length, 0, 'deck used up');
K.play(g, 'd');
eq([g.stock, g.waste], [deck, []], 'turned over in the same order');
g = K.deal(5, 3); K.play(g, 'd');
eq(g.waste, [deck[23], deck[22], deck[21]], 'draw three, last on top');
g.stock = ['AS', '2S']; K.play(g, 'd');
eq(g.stock.length, 0, 'draw what is left');
ok(table([]), 'd', false, 'nothing to draw');

// Undo and saving
g = K.deal(5, 3);
const start = JSON.stringify(g);
['d', 'd', 'd'].forEach((m) => K.play(g, m));
eq(K.undo(g).moves.length, 2, 'undo one');
eq(JSON.stringify(K.undo(K.undo(K.undo(g)))), start, 'undo to the start');
eq(JSON.stringify(K.undo(K.deal(5, 3))), start, 'undo with nothing to undo');
eq(K.replay(5, 3, ['d', '9f']), null, 'a broken save is refused');
eq(K.replay(5, 3, ['d', null]), null, 'a damaged save is refused');

// Tapping
g = table(['|2S', '|3H', '|3D', '|KS QH', '', '', '4C|KD'], { found: { S: 1, H: 0, C: 0, D: 0 }, waste: ['KC'] });
eq(K.bestMove(g, '0', 1), '0f', 'foundation first');
g.found.S = 0;
eq(K.bestMove(g, '0', 1), '011', 'then a column');
eq(K.bestMove(g, '3', 2), null, 'a settled king stays put');
eq(K.bestMove(g, '6', 1), '641', 'a king covering cards moves');
eq(K.bestMove(g, 'w', 1), 'w4', 'king from the waste');
eq(K.bestMove(g, '1', 1), null, 'nowhere to go');

// Finishing
const nearly = { S: 12, H: 13, C: 13, D: 12 };
eq(K.canFinish(table(['|KS'], { found: nearly, stock: ['KD'] })), true, 'draw one can finish from the deck');
eq(K.canFinish(table(['|KS'], { found: nearly, stock: ['KD'], draw: 3 })), false, 'draw three cannot');
eq(K.canFinish(table(['KD|KS'], { found: nearly })), false, 'not with a hidden card');
eq(K.canFinish(table([], { found: { S: 13, H: 13, C: 13, D: 13 } })), false, 'not once won');

// Hints
eq(K.hint(table(['|5S', '|AH'], {})), '1f', 'hint: ace goes up');
eq(K.hint(table(['4C|5S', '|6H'], {})), '011', 'hint: turn over a card');
eq(K.hint(table(['|5S', '|7C'], { stock: ['6D'] })), 'd', 'hint: draw');
eq(K.hint(table(['|5S', '|7C'], { stock: ['9D'] })), null, 'hint: nothing helps');

// The endings
eq(Object.values(Party.FONT).every((r) => r.length === 7 && r.every((n) => n >= 0 && n < 32)), true, 'letters are five by seven');
eq(Party.dotsOf('L!').width, 7, 'narrow letters take less room');
Personal.endings.forEach((ending) => {
  const words = ending.words;
  eq(typeof Party.SHOWS[ending.show], 'function', 'there is a show called ' + ending.show);
  eq(words.every((l) => [...l].every((ch) => ch === ' ' || Party.FONT[ch])), true, 'every letter can be drawn in ' + words);
  eq(ending.show !== 'dance' || Party.arrange(words, { left: 0, top: 0, width: 345, height: 420 }).spots.length >= 52, true, 'enough cards in ' + words + ' to make the dancer');
  [[345, 420], [345, 250], [400, 700]].forEach((a) => {
    const plan = Party.arrange(words, { left: 10, top: 50, width: a[0], height: a[1] });
    eq(plan.spots.every((s) => s.x > 10 && s.x < 10 + a[0] && s.y > 50 && s.y < 50 + a[1]), true, words + ' fits in ' + a);
  });
});
Object.keys(Party.POSES).forEach((name) => {
  const dots = Party.figure(Party.POSES[name]);
  eq(dots.length, 52, 'the dancer is one whole deck in ' + name);
  eq(Math.abs(Math.min(...dots.map((d) => d.y))) < 0.05, true, 'the dancer stands on the ground in ' + name);
});

// The fireworks, on a pretend screen that leaves out the letters.
[[390, 844], [320, 568]].forEach(([W, H]) => {
  const o = { lines: ['YOU DID', 'GOOD', 'KID!'], area: { left: 15, top: 60, width: W - 30, height: H / 2 }, cardWidth: W * 0.13 };
  const show = Party.SHOWS.fireworks({
    o, W, H, mixed: (list) => list.slice().reverse(),
    card: (i) => ({ i, fromX: W * (0.1 + 0.13 * (i % 4)), fromY: 100, roll: 2, flip: 5 }),
    waiting: (c) => ({ x: c.fromX, y: c.fromY, w: o.cardWidth }), toLetter: (p) => p
  });
  let away = 0, jump = 0, moving = 0, before = null;
  for (let t = 0; t < show.wordsAt; t += 1 / 60) {
    const now = show.cards.map((c) => show.place(c, t));
    now.forEach((p, i) => {
      if (!(p.x > 0 && p.x < W && p.y < H)) { away++; }
      if (!before) { return; }
      const far = Math.hypot(p.x - before[i].x, p.y - before[i].y);
      jump = Math.max(jump, far);
      if (t - 1 / 60 > show.leave - 0.3 && far > 0) { moving++; }
    });
    before = now;
  }
  eq([away, moving, jump < H * 0.05], [0, 0, true], 'the fireworks stay on the screen, come to rest and never jump at ' + W + ' by ' + H + ' (furthest ' + jump + ')');
  eq(show.cards.every((c) => c.leave >= show.leave && c.leave < show.wordsAt - 0.95), true, 'the sign waits for the last card to land');
});

print('rules: ' + passed + ' passed, ' + failed + ' failed');
if (failed) { quit(1); }
