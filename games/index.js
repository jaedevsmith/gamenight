'use strict';
// Game registry. To add a game: drop an engine in this folder exporting
// { name, create, move, view, summary, turnMessage, currentPlayer, finalScores } and a matching
// renderer in public/games/<type>.js, then list it here.
module.exports = {
  'five-crowns': require('./five-crowns'),
  'phase-10': require('./phase-10'),
  'mexican-train': require('./mexican-train'),
  rummikub: require('./rummikub'),
  scrabble: require('./scrabble'),
  'monopoly-deal': require('./monopoly-deal'),
  cribbage: require('./cribbage'),
  'hand-and-foot': require('./hand-and-foot'),
  canasta: require('./canasta'),
  'five-dice': require('./five-dice'),
  stratego: require('./stratego'),
  spades: require('./spades'),
  poker: require('./poker'),
  solitaire: require('./solitaire'),
  sudoku: require('./sudoku'),
  'office-trivia': require('./office-trivia'),
};
