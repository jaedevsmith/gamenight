'use strict';
const assert = require('assert');
const mt = require('../games/mexican-train');
const M = mt.MEX;

assert.strictEqual(mt.buildTiles().length, 91);

function check(s) {
  const all = [...s.boneyard, ...Object.values(s.hands).flat(), ...Object.values(s.trains).flatMap((t) => t.tiles)];
  assert.strictEqual(all.length, 90, 'tile count (engine double is out of play)');
  assert.strictEqual(new Set(all.map((t) => t.id)).size, 90, 'no duplicated tiles');
  const e = 12 - s.round;
  assert(!all.some((t) => t.a === e && t.b === e), 'engine double is not dealt');
  for (const tr of Object.values(s.trains)) {
    let end = e;
    for (const t of tr.tiles) {
      assert(t.a === end || t.b === end, 'train is connected');
      assert.strictEqual(t.out, t.a === end ? t.b : t.a);
      end = t.out;
    }
  }
}
// Build a round where Player1 moves first, both hands are exactly as given, and the boneyard deals `draws` in order.
function rig(player1, player2, draws = []) {
  const s = mt.create(['Player1', 'Player2']);
  const all = [...s.boneyard, ...s.hands.Player1, ...s.hands.Player2];
  const take = ([a, b]) => all.splice(all.findIndex((t) => t.a === Math.min(a, b) && t.b === Math.max(a, b)), 1)[0];
  s.hands.Player1 = player1.map(take);
  s.hands.Player2 = player2.map(take);
  const next = draws.map(take);
  s.boneyard = [...all, ...next.reverse()];
  s.turn = 0;
  return s;
}
const id = (s, p, a, b) => s.hands[p].find((t) => t.a === Math.min(a, b) && t.b === Math.max(a, b)).id;
const play = (s, p, a, b, train) => mt.move(s, p, { type: 'play', tileId: id(s, p, a, b), train });

let s = mt.create(['Player1', 'Player2']);
assert.strictEqual(s.hands.Player1.length, 15);
assert.strictEqual(s.boneyard.length, 60);
check(s);

// A: placement, drawing, open trains, covering your own double
s = rig([[12, 5], [12, 7], [5, 5], [5, 9], [3, 4], [9, 2]], [[1, 2], [2, 3], [3, 3]], [[1, 4], [12, 1]]);
check(s);
assert.throws(() => mt.move(s, 'Player2', { type: 'draw' }), /turn/);
assert.throws(() => mt.move(s, 'Player1', { type: 'draw' }), /have to play/);
assert.throws(() => play(s, 'Player1', 12, 5, 'Player2'), /isn't open/);
assert.throws(() => play(s, 'Player1', 3, 4, 'Player1'), /doesn't have a 12/);
assert.throws(() => play(s, 'Player1', 12, 5, 'nope'), /doesn't exist/);
assert.throws(() => play(s, 'Player1', 12, 5, '__proto__'), /doesn't exist/);
assert.throws(() => mt.move(s, 'Player1', { type: 'play', tileId: 9999, train: 'Player1' }), /isn't in your hand/);
play(s, 'Player1', 12, 5, 'Player1');
assert.strictEqual(s.trains.Player1.tiles[0].out, 5);
assert.strictEqual(mt.currentPlayer(s), 'Player2');
assert.strictEqual(mt.legalMoves(s, 'Player2').length, 0);
mt.move(s, 'Player2', { type: 'draw' }); // draws 1|4, still stuck
assert.strictEqual(s.hands.Player2.length, 4);
assert.strictEqual(s.trains.Player2.open, true, 'stuck after drawing opens your train');
assert.strictEqual(mt.currentPlayer(s), 'Player1');
play(s, 'Player1', 12, 7, 'Player2');
assert.strictEqual(s.trains.Player2.open, true, "someone else playing on it doesn't close it");
mt.move(s, 'Player2', { type: 'draw' }); // draws 12|1, playable
assert.strictEqual(mt.currentPlayer(s), 'Player2', 'drew a playable tile, still her turn');
assert.throws(() => mt.move(s, 'Player2', { type: 'draw' }), /have to play/);
assert.deepStrictEqual(mt.legalMoves(s, 'Player2').map((m) => m.train), [M]);
play(s, 'Player2', 12, 1, M);
play(s, 'Player1', 5, 5, 'Player1');
assert.strictEqual(s.openDouble, 'Player1');
assert.strictEqual(mt.currentPlayer(s), 'Player1', 'a double gives another turn');
assert(mt.legalMoves(s, 'Player1').every((m) => m.train === 'Player1'));
s.hands.Player1.push(...s.boneyard.splice(s.boneyard.findIndex((t) => t.a === 1 && t.b === 8), 1)); // a tile that fits the Mexican train
assert.throws(() => play(s, 'Player1', 1, 8, M), /has to be covered first/);
play(s, 'Player1', 5, 9, 'Player1');
assert.strictEqual(s.openDouble, null);
assert.strictEqual(mt.currentPlayer(s), 'Player2');
play(s, 'Player2', 1, 2, M);
s.trains.Player1.open = true;
play(s, 'Player1', 9, 2, 'Player1');
assert.strictEqual(s.trains.Player1.open, false, 'playing on your own train closes it');
check(s);
let v = mt.view(s, 'Player1');
assert.strictEqual(JSON.stringify(v).includes('boneyard"'), false);
assert.strictEqual(v.hands, undefined);
assert.deepStrictEqual(v.legal, [], 'no legal moves listed when it is not your turn');
assert(mt.view(s, 'Player2').legal.length > 0 || mt.legalMoves(s, 'Player2').length === 0);

// B: a double you can't cover becomes the next player's problem, even on a closed train
s = rig([[12, 6], [6, 6], [1, 2]], [[6, 1], [12, 3], [4, 4]], [[2, 2]]);
play(s, 'Player1', 12, 6, 'Player1');
play(s, 'Player2', 12, 3, 'Player2');
play(s, 'Player1', 6, 6, 'Player1');
mt.move(s, 'Player1', { type: 'draw' }); // 2|2, can't cover
assert.strictEqual(mt.currentPlayer(s), 'Player2');
assert.strictEqual(s.openDouble, 'Player1');
assert.strictEqual(s.trains.Player1.open, true);
assert(mt.legalMoves(s, 'Player2').length && mt.legalMoves(s, 'Player2').every((m) => m.train === 'Player1'));
s.hands.Player2.push(...s.boneyard.splice(s.boneyard.findIndex((t) => t.a === 3 && t.b === 8), 1)); // fits her own train
assert.throws(() => play(s, 'Player2', 3, 8, 'Player2'), /has to be covered first/);
play(s, 'Player2', 6, 1, 'Player1');
assert.strictEqual(s.openDouble, null);
check(s);

// C: playing your last tile ends the round
s = rig([[12, 6]], [[1, 1], [2, 3]]);
play(s, 'Player1', 12, 6, 'Player1');
assert.strictEqual(s.round, 1);
assert.strictEqual(s.history[0].outBy, 'Player1');
assert.deepStrictEqual([s.scores.Player1[0], s.scores.Player2[0]], [0, 7]);
assert.strictEqual(s.hands.Player1.length, 15, 'next round dealt');
check(s);

// D: empty boneyard and nobody can move: round ends blocked
s = rig([[1, 2]], [[3, 4]]);
s.boneyard = [];
mt.move(s, 'Player1', { type: 'draw' });
assert.strictEqual(s.round, 0);
mt.move(s, 'Player2', { type: 'draw' });
assert.strictEqual(s.round, 1);
assert.strictEqual(s.history[0].outBy, null);
assert.deepStrictEqual([s.scores.Player1[0], s.scores.Player2[0]], [3, 7]);

let p;
// --- full games, random legal play ---
let outs = 0, blocked = 0;
for (let g = 0; g < 25; g++) {
  s = mt.create(['Player1', 'Player2']);
  let turns = 0;
  while (s.status === 'active') {
    assert(++turns < 20000, 'game never ended');
    p = mt.currentPlayer(s);
    const moves = mt.legalMoves(s, p);
    const before = s.history.length;
    if (moves.length) { const m = moves[Math.floor(Math.random() * moves.length)]; mt.move(s, p, { type: 'play', tileId: m.tileId, train: m.train }); }
    else mt.move(s, p, { type: 'draw' });
    if (s.status === 'active') check(s);
    if (s.history.length > before) {
      const h = s.history[before];
      if (h.outBy) { outs++; assert.strictEqual(h.results[h.outBy].points, 0); } else blocked++;
      for (const q of s.players) assert.strictEqual(h.results[q].points, mt.pips(h.results[q].left));
    }
  }
  assert.strictEqual(s.history.length, 13);
  assert.deepStrictEqual(s.history.map((h) => h.engine), [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
  assert(s.winners.length >= 1);
}
assert(outs > 0);
console.log(`mexican train tests passed: 25 full 13-round games (${outs} rounds won by going out, ${blocked} blocked)`);
