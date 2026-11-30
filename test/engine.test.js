'use strict';
const assert = require('assert');
const fc = require('../games/five-crowns');

const C = (r, s, id) => ({ r, s, id: id ?? Math.floor(Math.random() * 1e9) });
const J = () => C(0, 'J');

// --- meld rules ---
assert(fc.isMeld([C(5, 'S'), C(5, 'H'), C(5, 'S')], 3), 'book with duplicate suit');
assert(fc.isMeld([C(5, 'S'), C(6, 'S'), C(7, 'S')], 3), 'run');
assert(!fc.isMeld([C(5, 'S'), C(6, 'H'), C(7, 'S')], 3), 'mixed-suit run');
assert(!fc.isMeld([C(5, 'S'), C(6, 'S')], 3), 'too short');
assert(fc.isMeld([C(5, 'S'), J(), C(7, 'S')], 3), 'joker fills gap');
assert(fc.isMeld([C(5, 'S'), C(3, 'H'), C(7, 'S')], 3), 'wild rank fills gap');
assert(!fc.isMeld([C(5, 'S'), C(3, 'H'), C(7, 'S')], 4), '3 is not wild in round 2');
assert(!fc.isMeld([C(5, 'S'), J(), C(9, 'S')], 3), 'gap too wide');
assert(!fc.isMeld([C(5, 'S'), C(5, 'S'), C(6, 'S')], 3), 'duplicate rank in run');
assert(fc.isMeld([C(12, 'T'), C(13, 'T'), J()], 3), 'run at the top end: wild goes below');
assert(fc.isMeld([J(), J(), C(4, 'H')], 3), 'two wilds and a natural');

// --- deck ---
const deck = fc.buildDeck();
assert.strictEqual(deck.length, 116);
assert.strictEqual(deck.filter((c) => c.r === 0).length, 6);
assert.strictEqual(new Set(deck.map((c) => c.id)).size, 116);

// --- solver ---
let r = fc.solve([C(5, 'S'), C(5, 'H'), C(5, 'D'), C(9, 'C'), C(10, 'C'), C(11, 'C'), C(13, 'T')], 3);
assert.strictEqual(r.points, 13);
assert.strictEqual(r.melds.length, 2);
// Card shared between a possible book and run: must choose the split that melds everything.
r = fc.solve([C(7, 'S'), C(7, 'H'), C(7, 'D'), C(7, 'C'), C(8, 'C'), C(9, 'C')], 3);
assert.strictEqual(r.points, 0);
// Wild left over scores 20, joker 50.
assert.strictEqual(fc.solve([C(4, 'S'), C(9, 'H')], 4).points, 29);
assert.strictEqual(fc.solve([J(), C(9, 'H')], 4).points, 59);
// Better to use the wild on the expensive pair.
r = fc.solve([C(13, 'S'), C(13, 'H'), C(4, 'S'), C(4, 'H'), J()], 3);
assert.strictEqual(r.points, 8);
// Worst-case size finishes quickly.
const big = [J(), J(), J(), C(3, 'S'), C(3, 'H'), C(3, 'D'), C(13, 'S'), C(13, 'H'), C(9, 'T'), C(10, 'T'), C(4, 'C'), C(6, 'D'), C(8, 'H')];
let t = Date.now();
fc.solve(big, 3);
assert(Date.now() - t < 2000, 'solver too slow');

// --- full games with random-ish bots, checking invariants every move ---
function check(state) {
  const all = [...state.deck, ...state.discard, ...Object.values(state.hands).flat()];
  assert.strictEqual(all.length, 116, 'card count');
  assert.strictEqual(new Set(all.map((c) => c.id)).size, 116, 'no duplicated cards');
}
let outs = 0;
for (let g = 0; g < 40; g++) {
  const s = fc.create(['Player1', 'Player2']);
  let moves = 0;
  while (s.status === 'active') {
    assert(++moves < 20000, 'game never ended');
    const p = fc.currentPlayer(s);
    const wr = fc.wildRankFor(s.round);
    assert.strictEqual(s.hands[p].length, s.round + 3);
    const v = fc.view(s, p);
    assert.strictEqual(JSON.stringify(v).includes('"deck"'), false, 'view leaks deck');
    assert.throws(() => fc.move(s, p === 'Player1' ? 'Player2' : 'Player1', { type: 'draw' }), /turn/);
    assert.throws(() => fc.move(s, p, { type: 'discard', cardId: s.hands[p][0].id }), /Draw/);
    fc.move(s, p, { type: 'draw', from: Math.random() < 0.3 ? 'discard' : 'deck' });
    check(s);
    // Bot: discard whatever leaves the best hand; go out when possible.
    const hand = s.hands[p];
    let bestIdx = 0, bestPts = Infinity;
    hand.forEach((c, i) => {
      const pts = fc.solve(hand.filter((_, j) => j !== i), wr).points;
      if (pts < bestPts) { bestPts = pts; bestIdx = i; }
    });
    const histLen = s.history.length;
    if (bestPts > 0 && !s.wentOut) {
      assert.throws(() => fc.move(s, p, { type: 'discard', cardId: hand[bestIdx].id, goOut: true }), /can't go out/);
      assert.strictEqual(s.hands[p].length, s.round + 4, 'failed go-out must not change the hand');
    }
    const goOut = bestPts === 0 && !s.wentOut;
    if (goOut) outs++;
    fc.move(s, p, { type: 'discard', cardId: hand[bestIdx].id, goOut });
    check(s);
    if (s.history.length > histLen) {
      const h = s.history[histLen];
      assert.strictEqual(h.results[h.outBy].points, 0, 'player who went out scores 0');
      for (const q of s.players) {
        const res = h.results[q];
        assert.strictEqual(res.melds.flat().length + res.leftover.length, h.round + 3);
        for (const m of res.melds) assert(fc.isMeld(m, h.wildRank));
        assert.strictEqual(res.leftover.reduce((a, c) => a + fc.cardPoints(c, h.wildRank), 0), res.points);
      }
    }
  }
  assert.strictEqual(s.history.length, 11);
  assert.strictEqual(s.scores.Player1.length, 11);
  assert(s.winners.length >= 1);
  assert.throws(() => fc.move(s, 'Player1', { type: 'draw' }), /over/);
}
assert.strictEqual(outs, 40 * 11);
console.log('engine tests passed: 40 full games, every round ended by someone going out');
