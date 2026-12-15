'use strict';
// Claude for Double Solitaire: the Klondike planner from the race solitaires plays its own layout on the
// shared foundations; when it has nothing better it turns a card (ending its turn), and passes at the end.
const { klondike } = require('./patience');
function choose(view, me, level) {
  if (view.turn !== me) return [];
  const opts = klondike.choose({ mine: view.mine, myMoves: view.myMoves }, `${me}:double`, level).filter((a) => a.type !== 'finish' && a.type !== 'redeal');
  // Pass only when there's no card left to turn (a slip should never throw the game away).
  return opts.some((a) => a.type === 'draw') ? opts : [...opts, { type: 'pass' }];
}
module.exports = { 'double-solitaire': { choose } };
