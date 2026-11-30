'use strict';
// House rule: a whole train on your first turn of each round.
const assert = require('assert');
const E = require('../games/mexican-train');
const { playTurn, waitingOn } = require('../bots');
// Rigged first turn: engine 12, Player1 holds 12|5, 5|5, 5|3, 3|9 and junk.
const s = E.create(['Player1', 'Player2'], { rules: { firstTrain: true } });
s.turn = 0; s.round = 0;
const T = (id, a, b) => ({ id, a, b });
s.hands.Player1 = [T(901, 5, 12), T(902, 5, 5), T(903, 3, 5), T(904, 3, 9), T(905, 0, 1), T(906, 2, 4)];
let v = E.view(s, 'Player1');
assert(v.mayChain && !v.chaining);
E.move(s, 'Player1', { type: 'play', tileId: 901, train: 'Player1' });
v = E.view(s, 'Player1');
assert(v.chaining && v.turn === 'Player1', 'still my turn after the first tile');
assert(v.legal.every((m) => m.train === 'Player1'), 'only my own train while chaining');
assert.throws(() => E.move(s, 'Player1', { type: 'play', tileId: 902, train: '*' }), /own train/);
assert.throws(() => E.move(s, 'Player1', { type: 'draw' }), /Done/);
E.move(s, 'Player1', { type: 'play', tileId: 902, train: 'Player1' }); // a double mid-train needs no cover
assert.strictEqual(E.view(s, 'Player1').openDouble, null);
E.move(s, 'Player1', { type: 'play', tileId: 903, train: 'Player1' });
E.move(s, 'Player1', { type: 'done' });
v = E.view(s, 'Player2');
assert.strictEqual(v.turn, 'Player2'); assert.strictEqual(s.trains.Player1.tiles.length, 3);
// Player1's second turn is a normal one-tile turn.
s.hands.Player2 = [T(950, 12, 11)]; s.hands.Player2.push(T(951, 0, 0));
E.move(s, 'Player2', { type: 'play', tileId: 950, train: '*' }); // Player2 plays on the Mexican train: normal turn, chance used
assert.strictEqual(E.view(s, 'Player1').turn, 'Player1'); assert.strictEqual(E.view(s, 'Player1').mayChain, false);
E.move(s, 'Player1', { type: 'play', tileId: 904, train: 'Player1' });
assert.strictEqual(E.view(s, 'Player2').turn, 'Player2', 'second turn is one tile');
// Ending on a double: it has to be covered next.
const s2 = E.create(['Player1', 'Player2'], { rules: { firstTrain: true } });
s2.turn = 0;
s2.hands.Player1 = [T(901, 4, 12), T(902, 4, 4), T(905, 0, 1)];
E.move(s2, 'Player1', { type: 'play', tileId: 901, train: 'Player1' });
E.move(s2, 'Player1', { type: 'play', tileId: 902, train: 'Player1' });
// nothing else fits: the train ends on its own, on a double
assert.strictEqual(s2.chaining, null); assert.strictEqual(s2.openDouble, 'Player1'); assert.strictEqual(E.currentPlayer(s2), 'Player2');
// Off by default.
const s3 = E.create(['Player1', 'Player2']);
assert.strictEqual(E.view(s3, E.currentPlayer(s3)).mayChain, false);
// Bots play whole games with the rule on, at every level.
for (const level of ['easy', 'medium', 'hard']) for (let g = 0; g < 3; g++) {
  let st = E.create(['A', 'B'], { rules: { firstTrain: true } }); let n = 0;
  while (st.status === 'active') { const r = playTurn('mexican-train', E, st, waitingOn(E, st)[0], level); assert(!r.error, r.error); st = r.state; assert(++n < 5000); }
}
console.log('first-turn train rule ok');
