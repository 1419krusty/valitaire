/* See tools/solve.js. Prints js/deals.js. */
(function (root) {
  const WANTED = 2000, LIMIT = 15000, seeds = [];
  let seed = 0;
  while (seeds.length < WANTED) {
    seed++;
    const moves = root.Solver.solve(seed, LIMIT);
    if (moves && root.Solver.proven(seed, moves)) { seeds.push(seed); }
  }
  print('/* Made by tools/make-deals.js. Seeds of deals that can be won, whether drawing one card or three. */');
  print('this.WinnableDeals = [' + seeds.join(',').replace(/((?:\d+,){20})/g, '$1\n') + '];');
})(this);
