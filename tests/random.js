/* Random legal moves: the cards always add up, and saving changes nothing. */
const K = this.Klondike, rng = K.rngFrom(20261227);
function check(ok, what, g) { if (!ok) { print('FAIL ' + what + '\n' + (JSON.stringify(g) || '').slice(0, 1500)); quit(1); } }
const ALL = K.shuffled(1).sort().join();

function whole(g) {
  let cards = g.stock.concat(g.waste);
  g.cols.forEach((c) => {
    cards = cards.concat(c.down, c.up);
    check(c.up.length || !c.down.length, 'top card left face down', g);
    c.up.forEach((card, i) => {
      check(!i || (K.isRed(card) !== K.isRed(c.up[i - 1]) && K.rankOf(card) === K.rankOf(c.up[i - 1]) - 1), 'column out of order', g);
    });
  });
  K.SUITS.forEach((s) => { for (let i = 0; i < g.found[s]; i++) { cards.push(K.RANKS[i] + s); } });
  check(cards.sort().join() === ALL, 'a card is missing or doubled', g);
}

const every = ['d'];
['w', '0', '1', '2', '3', '4', '5', '6', 'S', 'H', 'C', 'D'].forEach((from) => {
  every.push(from + 'f');
  for (let t = 0; t < 7; t++) {
    if (from >= '0' && from <= '6') { for (let n = 1; n < 14; n++) { every.push(from + t + n); } } else { every.push(from + t); }
  }
});

for (let i = 0; i < 2000; i++) {
  let g = K.deal(i, i % 2 ? 1 : 3);
  for (let n = 0; n < 120; n++) {
    const can = every.filter((m) => K.legal(g, m));
    if (!can.length) { break; }
    K.play(g, can[Math.floor(rng() * can.length)]);
    whole(g);
  }
  const again = K.replay(g.seed, g.draw, JSON.parse(JSON.stringify(g.moves)));
  check(JSON.stringify(again) === JSON.stringify(g), 'saving and loading changed the game', g);
}
print('random games: 2000 fine');
