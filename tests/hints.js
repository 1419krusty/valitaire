const K = this.Klondike;
function check(ok, what, g) { if (!ok) { print('FAIL ' + what + '\n' + (JSON.stringify(g) || '').slice(0, 1500)); quit(1); } }

// Following every hint must always come to an end, and Finish must always win.
let wins = 0, finishes = 0;
const draw = +arguments[0];   // 1 or 3
{
  for (let i = 0; i < 1000; i++) {
    const g = K.deal(WinnableDeals[i], draw);
    let m, steps = 0;
    while (!K.won(g) && (m = K.hint(g))) {
      check(K.legal(g, m), 'illegal hint ' + m, g);
      check(++steps < 3000, 'hints go round in circles', g);
      K.play(g, m);
      if (K.canFinish(g)) {
        finishes++;
        for (let n = 0; !K.won(g); n++) { check(n < 500, 'finish gets stuck', g); K.play(g, K.finishMove(g)); }
      }
    }
    if (K.won(g)) { wins++; }
  }
}
print('hints drawing ' + draw + ': win ' + wins / 10 + '% alone, ' + finishes + ' finishes fine');
