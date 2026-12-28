/*
 * Everything that makes the game Valerie's: words, colors and the card back.
 * This page is public, so nothing private belongs in here.
 */
this.Personal = {
  title: 'Valitaire',

  // The endings, which take turns, one for each win. `show` is what the cards do
  // ('tornado', 'dance' or 'fireworks') and `words` is what they spell, a line at a time.
  // Capitals, spaces and ! only. Up to about eight letters to a line.
  endings: [
    { show: 'tornado', words: ['GREAT', 'JOB', 'VALERIE!'] },
    { show: 'dance', words: ['VALERIE', 'FOR THE', 'WIN!'] },
    { show: 'fireworks', words: ['YOU DID', 'GOOD', 'KID!'] }
  ],

  // Any of the colors named at the top of style.css can be changed here.
  colors: { '--table': '#14532d', '--table-dark': '#0f3f22', '--accent': '#ffd54a' },

  // A picture 100 wide and 145 tall. It fills the back of every card.
  cardBack: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="145" viewBox="0 0 100 145" preserveAspectRatio="none">' +
    '<defs><pattern id="p" width="20" height="20" patternUnits="userSpaceOnUse">' +
    '<path d="M10 1L19 10L10 19L1 10z" fill="#3f6fb5"/><circle cx="10" cy="10" r="2.6" fill="#dbe7fa"/></pattern></defs>' +
    '<rect width="100" height="145" fill="#fff"/><rect x="6" y="6" width="88" height="133" rx="7" fill="#24508f"/>' +
    '<rect x="10" y="12.500" width="80" height="120" fill="url(#p)"/></svg>'
};
