'use strict';
const assert = require('assert');
const cb = require('../games/cribbage');
let nid = 100;
const C = (r, s) => ({ id: nid++, r, s });
const H = (specs, st, crib) => cb.scoreHand(specs.map(([r, s]) => C(r, s)), C(...st), crib).total;

// --- counting hands ---
assert.strictEqual(H([[5, 'S'], [5, 'H'], [5, 'D'], [11, 'C']], [5, 'C']), 29, 'the perfect hand');
assert.strictEqual(H([[5, 'S'], [5, 'H'], [5, 'D'], [5, 'C']], [11, 'C']), 28);
assert.strictEqual(H([[7, 'S'], [7, 'H'], [8, 'D'], [8, 'C']], [9, 'S']), 24, '7-7-8-8-9: 4 fifteens, 2 pairs, 4 runs of 3');
assert.strictEqual(H([[4, 'S'], [5, 'H'], [6, 'D'], [6, 'C']], [5, 'S']), 24, '4-5-5-6-6: 4 fifteens, 2 pairs, 4 runs of 3');
assert.strictEqual(H([[1, 'S'], [2, 'H'], [3, 'D'], [4, 'C']], [5, 'S']), 7, 'run of 5 plus one fifteen');
assert.strictEqual(H([[2, 'S'], [4, 'H'], [6, 'D'], [8, 'C']], [10, 'S']), 0, 'all even cards: nothing');
assert.strictEqual(H([[2, 'H'], [4, 'H'], [6, 'H'], [8, 'H']], [12, 'S']), 4, 'four-card flush in hand');
assert.strictEqual(H([[2, 'H'], [4, 'H'], [6, 'H'], [8, 'H']], [12, 'S'], true), 0, 'four-card flush does not count in the crib');
assert.strictEqual(H([[2, 'H'], [4, 'H'], [6, 'H'], [8, 'H']], [12, 'H'], true), 5);
assert.strictEqual(H([[11, 'H'], [2, 'S'], [7, 'D'], [9, 'C']], [13, 'H']), 1, 'nobs only');
assert.strictEqual(H([[10, 'S'], [11, 'H'], [12, 'D'], [13, 'C']], [1, 'S']), 4, 'run of 4, no fifteens');
assert.strictEqual(H([[3, 'S'], [3, 'H'], [3, 'D'], [9, 'C']], [6, 'S']), 16, '3-3-3-9 with a 6: five fifteens and three pairs');
let parts = cb.scoreHand([C(4, 'S'), C(5, 'H'), C(6, 'D'), C(6, 'C')], C(5, 'S')).parts.map((p) => `${p.what}=${p.points}`);
assert.deepStrictEqual(parts, ['4 fifteens=8', '2 pairs=4', '4 runs of 3=12']);

// --- pegging ---
const peg = (ranks) => cb.scorePeg(ranks.map((r) => C(r, 'S'))).total;
assert.strictEqual(peg([7, 8]), 2, 'fifteen');
assert.strictEqual(peg([10, 5]), 2);
assert.strictEqual(peg([5, 5]), 2, 'pair');
assert.strictEqual(peg([5, 5, 5]), 6 + 2, 'three of a kind and fifteen');
assert.strictEqual(peg([2, 2, 2, 2]), 12);
assert.strictEqual(peg([3, 5, 4]), 3, 'run out of order');
assert.strictEqual(peg([3, 5, 4, 6]), 4);
assert.strictEqual(peg([3, 5, 9, 4]), 0, 'run broken by the 9');
assert.strictEqual(peg([9, 3, 5, 4]), 3, 'run in the last three');
assert.strictEqual(peg([4, 5, 6]), 3 + 2, 'run and fifteen');
assert.strictEqual(peg([10, 10, 11]), 0, 'ten, ten, jack: 30, and a jack does not pair a ten');
assert.strictEqual(peg([10, 11, 13, 1]), 2, 'thirty-one');
assert.strictEqual(peg([6, 6, 7]), 0);

// --- a rigged hand, played all the way through ---
function rig(player1, player2, starter, dealer = 'Player2') {
  const s = cb.create(['Player1', 'Player2']);
  s.dealer = s.players.indexOf(dealer);
  const all = [...s.deck, ...s.hands.Player1, ...s.hands.Player2];
  const take = ([r, su]) => all.splice(all.findIndex((c) => c.r === r && c.s === su), 1)[0];
  s.hands.Player1 = player1.map(take);
  s.hands.Player2 = player2.map(take);
  const st = take(starter);
  s.deck = [st]; // the cut can only find this card
  s.phase = 'discard';
  s.turn = s.players.indexOf(dealer === 'Player2' ? 'Player1' : 'Player2');
  return s;
}
const id = (s, p, r, su) => s.hands[p].find((c) => c.r === r && c.s === su).id;
const play = (s, p, r, su) => cb.move(s, p, { type: 'play', cardId: id(s, p, r, su) });

let s = rig([[7, 'S'], [8, 'S'], [9, 'D'], [10, 'C'], [13, 'H'], [2, 'D']], [[7, 'H'], [8, 'D'], [5, 'C'], [11, 'S'], [1, 'C'], [3, 'S']], [4, 'H']);
assert.strictEqual(cb.currentPlayer(s), 'Player1', 'non-dealer discards first');
assert.throws(() => cb.move(s, 'Player2', { type: 'discard', cardIds: [1, 2] }), /Player1's turn/);
assert.throws(() => cb.move(s, 'Player1', { type: 'discard', cardIds: [id(s, 'Player1', 13, 'H')] }), /exactly two/);
assert.throws(() => cb.move(s, 'Player1', { type: 'discard', cardIds: [id(s, 'Player1', 13, 'H'), id(s, 'Player1', 13, 'H')] }), /exactly two/);
assert.throws(() => cb.move(s, 'Player1', { type: 'discard', cardIds: [id(s, 'Player1', 13, 'H'), 999] }), /isn't in your hand/);
assert.throws(() => cb.move(s, 'Player1', { type: 'play', cardId: id(s, 'Player1', 7, 'S') }), /crib first/);
cb.move(s, 'Player1', { type: 'discard', cardIds: [id(s, 'Player1', 13, 'H'), id(s, 'Player1', 2, 'D')] });
assert.strictEqual(cb.view(s, 'Player1').starter, null, 'no starter until both have discarded');
assert.strictEqual(cb.currentPlayer(s), 'Player2');
cb.move(s, 'Player2', { type: 'discard', cardIds: [id(s, 'Player2', 1, 'C'), id(s, 'Player2', 3, 'S')] });
assert.strictEqual(s.phase, 'peg');
assert.strictEqual(s.starter.r, 4);
assert.strictEqual(cb.currentPlayer(s), 'Player1', 'non-dealer leads');
let v = cb.view(s, 'Player1');
assert.strictEqual(v.hands, undefined); assert.strictEqual(v.crib, undefined); assert.strictEqual(v.deck, undefined); assert.strictEqual(v.kept, undefined);
assert.strictEqual(v.cribCount, 4);
// Player1: 7S 8S 9D 10C; Player2: 7H 8D 5C JS
play(s, 'Player1', 7, 'S');                       // 7
play(s, 'Player2', 8, 'D');                      // 15 -> Player2 2
assert.deepStrictEqual(s.scores, { Player1: 0, Player2: 2 });
play(s, 'Player1', 9, 'D');                       // 24, run 7-8-9 -> Player1 3
assert.strictEqual(s.scores.Player1, 3);
assert.throws(() => play(s, 'Player2', 11, 'S'), /past 31/);
play(s, 'Player2', 7, 'H');                      // 31 for 2, and 8-9-7 is a run for 3; count resets; Player1 leads
assert.strictEqual(s.scores.Player2, 7);
assert.strictEqual(s.count, 0);
assert.strictEqual(cb.currentPlayer(s), 'Player1');
play(s, 'Player1', 10, 'C');                      // 10
play(s, 'Player2', 5, 'C');                      // 15 -> Player2 2
assert.strictEqual(s.scores.Player2, 9);
play(s, 'Player1', 8, 'S');                       // 23; Player2's jack would make 33: she says go automatically
assert.strictEqual(s.scores.Player1, 4, 'Player1 gets 1 for the go');
assert.strictEqual(s.count, 0);
assert.strictEqual(cb.currentPlayer(s), 'Player2');
const before = { ...s.scores };
play(s, 'Player2', 11, 'S');                     // last card -> Player2 1, then the show
// Show: Player1 7S 8S 9D 10C + 4H: run of 4 (4) + fifteen 7+8 (2) = 6. Player2 7H 8D 5C JS + 4H: fifteens 7+8, 5+J (4); run? 4-5 .. 7-8 no = 4... plus 4+J+A no.
const h = s.history[0];
assert.strictEqual(h.counts.length, 3);
assert.deepStrictEqual(h.counts.map((c) => [c.player, c.label]), [['Player1', 'hand'], ['Player2', 'hand'], ['Player2', 'crib']]);
assert.strictEqual(h.counts[0].total, 6);
assert.strictEqual(h.counts[1].total, 4);
// Crib: KH 2D AC 3S + 4H: run A-2-3-4 (4) + fifteens: K+2+3 (2), K+A+4 (2) = 8
assert.strictEqual(h.counts[2].total, 8);
assert.strictEqual(s.scores.Player1, before.Player1 + 6);
assert.strictEqual(s.scores.Player2, before.Player2 + 1 + 4 + 8);
assert.strictEqual(s.hand, 1);
assert.strictEqual(s.players[s.dealer], 'Player1', 'deal alternates');
assert.strictEqual(s.hands.Player1.length, 6);
assert.strictEqual(cb.currentPlayer(s), 'Player2');

// jack starter gives the dealer 2
s = rig([[7, 'S'], [8, 'S'], [9, 'D'], [10, 'C'], [13, 'H'], [2, 'D']], [[7, 'H'], [8, 'D'], [5, 'C'], [12, 'S'], [1, 'C'], [3, 'S']], [11, 'H']);
cb.move(s, 'Player1', { type: 'discard', cardIds: [id(s, 'Player1', 13, 'H'), id(s, 'Player1', 2, 'D')] });
cb.move(s, 'Player2', { type: 'discard', cardIds: [id(s, 'Player2', 1, 'C'), id(s, 'Player2', 3, 'S')] });
assert.deepStrictEqual(s.scores, { Player1: 0, Player2: 2 });

// reaching 121 while pegging ends the game on the spot; the non-dealer's count comes first in the show
s = rig([[7, 'S'], [8, 'S'], [9, 'D'], [10, 'C'], [13, 'H'], [2, 'D']], [[7, 'H'], [8, 'D'], [5, 'C'], [12, 'S'], [1, 'C'], [3, 'S']], [4, 'H']);
s.scores = { Player1: 100, Player2: 119 };
cb.move(s, 'Player1', { type: 'discard', cardIds: [id(s, 'Player1', 13, 'H'), id(s, 'Player1', 2, 'D')] });
cb.move(s, 'Player2', { type: 'discard', cardIds: [id(s, 'Player2', 1, 'C'), id(s, 'Player2', 3, 'S')] });
play(s, 'Player1', 7, 'S');
play(s, 'Player2', 8, 'D'); // fifteen for 2 -> 121
assert.strictEqual(s.status, 'finished');
assert.deepStrictEqual(s.winners, ['Player2']);
assert.strictEqual(s.scores.Player2, 121);
assert.throws(() => play(s, 'Player1', 9, 'D'), /over/);

// --- full games, random legal play ---
let hands = 0;
for (let g = 0; g < 200; g++) {
  s = cb.create(['Player1', 'Player2']);
  let n = 0;
  while (s.status === 'active') {
    assert(++n < 5000, 'game never ended');
    const p = cb.currentPlayer(s);
    const hand = s.hands[p];
    if (s.phase === 'discard') { assert.strictEqual(hand.length, 6); cb.move(s, p, { type: 'discard', cardIds: [hand[0].id, hand[1].id] }); }
    else {
      const ok = hand.filter((c) => s.count + cb.value(c) <= 31);
      assert(ok.length, 'the player to move always has a legal card');
      cb.move(s, p, { type: 'play', cardId: ok[Math.floor(Math.random() * ok.length)].id });
      assert(s.count <= 31);
    }
  }
  assert.strictEqual(s.scores[s.winners[0]], 121);
  assert(s.scores[s.players.find((q) => q !== s.winners[0])] < 121);
  hands += s.history.length;
}
console.log(`cribbage tests passed: 200 simulated games, about ${Math.round(hands / 200)} hands each`);
