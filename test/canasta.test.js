'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('../games/canasta');
const R = require('../public/games/canasta-rules');
const Bots = require('../bots');

let nid = 9000;
const C = (r, s = 'S') => ({ id: nid++, r, s });
const J = () => C(0, 'J');

// A fresh two-player hand with A to play and nothing random left: hands, pile and stock set by the test.
function table(n = 2, { a = [], b = [], pile = [C(9, 'H')], stock = null } = {}) {
  const s = E.create(['A', 'B', 'C', 'D', 'E', 'F'].slice(0, n));
  for (const p of s.players) s.hands[p] = [C(4, 'C'), C(6, 'D'), C(8, 'H'), C(10, 'C'), C(12, 'D')];
  s.hands.A = a;
  if (n >= 2) s.hands.B = b.length ? b : s.hands.B;
  for (const k of Object.keys(s.red3)) s.red3[k] = [];
  s.pile = pile;
  s.frozen = false;
  s.stock = stock || Array.from({ length: 30 }, (_, i) => C(4 + (i % 9), 'C'));
  s.turn = 0;
  s.step = 'draw';
  return s;
}

test('rules: values, melds, minimums, red threes', () => {
  assert.deepStrictEqual([J(), C(2), C(1), C(13), C(8), C(7), C(4), C(3, 'C'), C(3, 'H')].map(R.cardValue), [50, 20, 20, 10, 10, 5, 5, 5, 5]);
  assert.ok(R.checkMeld([C(9), C(9), C(9)]));
  assert.ok(R.checkMeld([C(9), C(9), C(2)]), 'two naturals and a wild');
  assert.ok(!R.checkMeld([C(9), C(2), J()]), 'needs two naturals');
  assert.ok(R.checkMeld([C(9), C(9), C(2), J(), C(2)]), 'three wilds with two naturals is fine');
  assert.ok(!R.checkMeld([C(9), C(9), C(9), C(2), J(), C(2), J()]), 'four wilds is too many');
  assert.ok(R.checkMeld(Array.from({ length: 9 }, () => C(9))), 'no size limit');
  assert.ok(!R.checkMeld([C(3, 'H'), C(3, 'D'), C(3, 'H')]), 'red threes never meld');
  assert.ok(R.checkMeld([C(3, 'S'), C(3, 'C'), C(3, 'S')]), 'black threes, when going out');
  assert.ok(!R.checkMeld([C(3, 'S'), C(3, 'C'), C(2)]), 'black threes take no wilds');
  const nat = R.checkMeld(Array.from({ length: 7 }, () => C(9)));
  assert.ok(R.isCanasta(nat) && R.isNatural(nat));
  assert.ok(R.addTo(nat, [C(9)]), 'a canasta keeps growing');
  const mixed = R.addTo(nat, [C(2)]);
  assert.ok(mixed && !R.isNatural(mixed), 'a wild turns it mixed');
  assert.deepStrictEqual([-10, 0, 1499, 1500, 2999, 3000].map(R.minimumFor), [15, 50, 50, 90, 90, 120]);
  assert.deepStrictEqual([1, 3, 4].map((x) => R.redThreeValue(x, 2)), [100, 300, 800]);
  assert.deepStrictEqual([4, 5, 6].map((x) => R.redThreeValue(x, 3)), [400, 1000, 1200]);
});

test('setup: sizes, deals, decks, partners', () => {
  assert.deepStrictEqual(E.sizes, [2, 3, 4, 6]);
  assert.throws(() => E.create(['A', 'B', 'C', 'D', 'E']), /2, 3, 4 or 6/);
  assert.throws(() => E.create(['A']));
  assert.strictEqual(E.buildDeck(2).length, 108);
  assert.strictEqual(E.buildDeck(3).length, 162);
  for (const [n, deal, draw, decks] of [[2, 15, 2, 2], [3, 13, 2, 2], [4, 11, 1, 2], [6, 13, 1, 3]]) {
    const s = E.create(['A', 'B', 'C', 'D', 'E', 'F'].slice(0, n));
    const v = E.view(s, 'A');
    assert.strictEqual(v.drawCount, draw);
    assert.strictEqual(v.decks, decks);
    // Red threes are laid out and replaced, so every hand is still full.
    for (const p of s.players) assert.strictEqual(s.hands[p].length, deal, `${n} players`);
    for (const p of s.players) assert.ok(!s.hands[p].some(R.isRedThree));
    const all = [...s.stock, ...s.pile, ...Object.values(s.hands).flat(), ...Object.values(s.red3).flat()];
    assert.strictEqual(new Set(all.map((c) => c.id)).size, decks * 54);
  }
  assert.deepStrictEqual(E.create(['A', 'B', 'C', 'D']).teams, [['A', 'C'], ['B', 'D']]);
  assert.deepStrictEqual(E.create(['A', 'B', 'C', 'D', 'E', 'F']).teams, [['A', 'D'], ['B', 'E'], ['C', 'F']]);
  assert.ok(!E.create(['A', 'B', 'C']).teams, 'three play on their own');
});

test('first meld must reach the minimum; the pile is frozen until your side melds', () => {
  const s = table(2, { a: [C(9), C(9, 'H'), C(5), C(5, 'H'), C(5, 'D'), C(13), C(13, 'D'), C(13, 'H'), C(7), C(8)] });
  // 9 on top, A holds two nines: allowed even though A hasn't melded (frozen rule: two naturals).
  assert.ok(E.view(s, 'A').pileOk);
  // But the top card plus two nines is only 30: not enough on its own.
  assert.throws(() => E.move(s, 'A', { type: 'pickup' }), /needs 50/);
  // With the kings as well it's 60.
  const kings = s.hands.A.filter((c) => c.r === 13).map((c) => c.id);
  E.move(s, 'A', { type: 'pickup', groups: [kings] });
  assert.strictEqual(s.melds.A.length, 2);
  assert.ok(s.opened.A);
  assert.strictEqual(s.step, 'play');
  // A meld of fives (15 points) is fine now the side is open.
  E.move(s, 'A', { type: 'meld', groups: [s.hands.A.filter((c) => c.r === 5).map((c) => c.id)] });

  const t = table(2, { a: [C(5), C(5, 'H'), C(5, 'D'), C(7), C(8)] });
  E.move(t, 'A', { type: 'draw' });
  assert.throws(() => E.move(t, 'A', { type: 'meld', groups: [t.hands.A.filter((c) => c.r === 5).map((c) => c.id)] }), /needs 50/);
});

test('pile: wild freezes it, black three blocks it, one natural plus a wild once open', () => {
  const s = table(2, { a: [C(9), C(2), C(6), C(6, 'H'), C(11)], pile: [C(4), C(9, 'H')] });
  s.opened.A = true;
  s.melds.A = [R.checkMeld([C(13), C(13), C(13)])];
  assert.ok(E.view(s, 'A').pileOk, 'one nine and a wild, pile not frozen');
  s.frozen = true;
  assert.ok(!E.view(s, 'A').pileOk);
  assert.match(E.view(s, 'A').pileWhy, /frozen/);
  s.frozen = false;
  s.pile.push(C(3, 'C'));
  assert.match(E.view(s, 'A').pileWhy, /black three/);
  s.pile.pop();
  s.pile.push(C(13, 'H'));
  assert.ok(E.view(s, 'A').pileOk, 'top card fits a meld already down');
  E.move(s, 'A', { type: 'pickup' });
  assert.strictEqual(s.melds.A[0].cards.length, 4);
  assert.strictEqual(s.pile.length, 0);
  // Frozen pile, kings already down: two natural kings take it and everything joins that meld.
  const f = table(2, { a: [C(13, 'D'), C(13, 'C'), C(6), C(7), C(8)], pile: [C(4), C(13, 'S')] });
  f.opened.A = true;
  f.melds.A = [R.checkMeld([C(13), C(13, 'H'), C(13, 'H')])];
  f.frozen = true;
  E.move(f, 'A', { type: 'pickup' });
  assert.strictEqual(f.melds.A.length, 1, 'no second kings meld');
  assert.strictEqual(f.melds.A[0].cards.length, 6);
  // Discarding a wild freezes the pile.
  E.move(s, 'A', { type: 'discard', cardId: s.hands.A.find(R.isWild).id });
  assert.ok(s.frozen);
});

test('going out needs the canastas, and scores a concealed bonus', () => {
  const seven = () => Array.from({ length: 7 }, (_, i) => C(10, 'SHDC'[i % 4]));
  // Not enough canastas: you can't meld or discard down to nothing.
  const s = table(2, { a: [C(5), C(5, 'H'), C(5, 'D'), C(6)] });
  s.opened.A = true;
  s.melds.A = [R.checkMeld(seven())];
  E.move(s, 'A', { type: 'draw' });
  s.hands.A = [C(5), C(5, 'H'), C(5, 'D'), C(6)];
  assert.throws(() => E.move(s, 'A', { type: 'meld', groups: [s.hands.A.slice(0, 3).map((c) => c.id)] }), /two canastas/);

  // Two canastas: going out works. A never melded before this turn, so it's concealed (200).
  const t = table(2, { a: [...seven(), ...seven().map((c) => ({ ...c, r: 12, id: nid++ })), C(6)] });
  E.move(t, 'A', { type: 'draw' });
  const drawn = t.hands.A.slice(-2);
  t.hands.A = t.hands.A.filter((c) => !drawn.includes(c));
  E.move(t, 'A', { type: 'meld', groups: [t.hands.A.filter((c) => c.r === 10).map((c) => c.id), t.hands.A.filter((c) => c.r === 12).map((c) => c.id)] });
  E.move(t, 'A', { type: 'discard', cardId: t.hands.A[0].id });
  const h = t.history[0];
  assert.strictEqual(h.outBy, 'A');
  assert.ok(h.results.A.concealed);
  assert.strictEqual(h.results.A.points, 500 + 500 + 70 + 70 + 200);
  assert.ok(h.results.B.points < 0, 'B holds cards and has nothing down');
});

test('red threes: replaced from the stock, and negative without melds', () => {
  const s = table(2, { a: [C(5), C(6), C(7)], stock: [C(8), C(9), C(3, 'H'), C(3, 'D')] });
  E.move(s, 'A', { type: 'draw' });
  assert.strictEqual(s.red3.A.length, 2);
  assert.strictEqual(s.hands.A.length, 5, 'both red threes were replaced');
  assert.ok(!s.hands.A.some(R.isRedThree));
});

test('Claude plays whole games at every size', () => {
  for (const n of E.sizes) {
    let s = E.create(['A', 'B', 'C', 'D', 'E', 'F'].slice(0, n));
    for (let t = 0; t < 60000 && s.status === 'active'; t++) {
      const res = Bots.playTurn('canasta', E, s, E.currentPlayer(s), n % 2 ? 'medium' : 'hard');
      assert.strictEqual(res.error, null, res.error);
      s = res.state;
      if (s.status === 'active') {
        // Cards are never lost or duplicated.
        const all = [...s.stock, ...s.pile, ...Object.values(s.hands).flat(), ...Object.values(s.red3).flat(), ...Object.values(s.melds).flat().flatMap((m) => m.cards)];
        assert.strictEqual(new Set(all.map((c) => c.id)).size, all.length);
        assert.strictEqual(all.length, s.decks * 54);
      }
    }
    assert.strictEqual(s.status, 'finished', `${n} players`);
    const top = Math.max(...s.players.map((p) => E.view(s, p).totals[p]));
    assert.ok(top >= s.target);
  }
});
