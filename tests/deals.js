/* Solves every deal the game ships and plays the answer through the rules, both ways. */
function check(ok, what, g) { if (!ok) { print('FAIL ' + what + '\n' + (JSON.stringify(g) || '').slice(0, 1500)); quit(1); } }
// Shared out so several can run at once: this is part `part` of `parts`.
const part = +arguments[0], parts = +arguments[1];
check(new Set(WinnableDeals).size === WinnableDeals.length, 'a deal is listed twice');
const mine = WinnableDeals.filter((s, i) => i % parts === part);
mine.forEach((seed) => {
  const moves = Solver.solve(seed, 15000);
  check(moves && Solver.proven(seed, moves), 'deal cannot be won: ' + seed);
});
print('deals part ' + (part + 1) + ' of ' + parts + ': ' + mine.length + ' won both ways');
