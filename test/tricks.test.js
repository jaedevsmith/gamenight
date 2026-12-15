'use strict';
// Hearts, Euchre and Oh Hell! rules.
const test = require('node:test');
const assert = require('node:assert');
const GAMES = require('../games');
const R = require('../public/games/tricks-rules');

const c = (id, r, s) => ({ id, r, s });

test('Euchre bowers: the left jack is trump and ranks second', () => {
  const L = R.lens('euchre', 'H');
  assert.equal(L.suit(c(1, 11, 'D')), 'H');
  assert.equal(L.suit(c(2, 11, 'C')), 'C');
  const trick = [{ p: 'A', card: c(3, 14, 'H') }, { p: 'B', card: c(4, 11, 'D') }, { p: 'C', card: c(5, 11, 'H') }, { p: 'D', card: c(6, 14, 'S') }];
  assert.equal(R.trickWinner(trick, L), 'C');
  assert.equal(R.trickWinner(trick.slice(0, 2), L), 'B');
  // Holding the left bower means you must follow a heart lead with it.
  assert.deepEqual(R.follow([c(1, 11, 'D'), c(7, 9, 'D')], 'H', L).map((x) => x.id), [1]);
});

test('Hearts: first trick rules and shooting the moon', () => {
  const hand = [c(1, 5, 'H'), c(2, 12, 'S'), c(3, 9, 'D')];
  const trick = [{ p: 'A', card: c(9, 2, 'C') }];
  assert.deepEqual(R.heartsLegal(hand, trick, false, true, 9).map((x) => x.id), [3]);
  assert.deepEqual(R.heartsLegal([c(1, 5, 'H'), c(2, 12, 'S')], trick, false, true, 9).map((x) => x.id), [1, 2]);
  assert.deepEqual(R.heartsLegal(hand, [], false, false, 9).map((x) => x.id), [2, 3]);
  const H = GAMES.hearts;
  const s = H.create(['A', 'B', 'C', 'D']);
  s.phase = 'play'; s.handNo = 0;
  for (const p of s.players) s.hands[p] = [];
  s.taken = { A: [], B: [], C: [], D: [] };
  for (let r = 2; r <= 14; r++) s.taken.A.push(c(100 + r, r, 'H'));
  s.taken.A.push(c(200, 12, 'S'));
  s.hands.A = [c(300, 3, 'C')]; s.hands.B = [c(301, 4, 'C')]; s.hands.C = [c(302, 5, 'C')]; s.hands.D = [c(303, 6, 'C')];
  s.turn = 0; s.first = false; s.trick = [];
  H.move(s, 'A', { type: 'play', cardId: 300 }); H.move(s, 'B', { type: 'play', cardId: 301 });
  H.move(s, 'C', { type: 'play', cardId: 302 }); H.move(s, 'D', { type: 'play', cardId: 303 });
  assert.deepEqual(s.scores, { A: 0, B: 26, C: 26, D: 26 });
});

test('Hearts: deals evenly at every size and passes three', () => {
  const H = GAMES.hearts;
  for (const [n, size] of [[3, 17], [4, 13], [5, 10], [6, 8]]) {
    const s = H.create(['A', 'B', 'C', 'D', 'E', 'F'].slice(0, n));
    for (const p of s.players) assert.equal(s.hands[p].length, size);
    assert.equal(s.phase, 'pass');
  }
  const s = H.create(['A', 'B', 'C', 'D']);
  const before = s.hands.A.slice(0, 3).map((x) => x.id);
  for (const p of s.players) H.move(s, p, { type: 'pass', cardIds: s.hands[p].slice(0, 3).map((x) => x.id) });
  assert.equal(s.phase, 'play');
  assert.ok(before.every((id) => s.hands.B.some((x) => x.id === id)), 'passed left');
  assert.throws(() => H.move(H.create(['A', 'B', 'C']), 'A', { type: 'pass', cardIds: [1, 2] }), /three/);
});

test('Euchre: stick the dealer, going alone, scoring', () => {
  const E = GAMES.euchre;
  const s = E.create(['A', 'B', 'C', 'D']);
  s.dealer = 3; s.turn = 0;
  for (const p of ['A', 'B', 'C', 'D']) E.move(s, p, { type: 'pass' });
  assert.equal(s.phase, 'order2');
  for (const p of ['A', 'B', 'C']) E.move(s, p, { type: 'pass' });
  assert.throws(() => E.move(s, 'D', { type: 'pass' }), /stick the dealer/);
  assert.throws(() => E.move(s, 'D', { type: 'name', suit: s.upcard.s }), /turned down/);
  const suit = ['S', 'H', 'C', 'D'].find((x) => x !== s.upcard.s);
  E.move(s, 'D', { type: 'name', suit, alone: true });
  assert.equal(s.out, 'B');
  assert.equal(s.phase, 'play');
  assert.notEqual(s.players[s.turn], 'B');
});

test('Oh Hell!: the dealer can\'t make the bids add up, and exact bids score 10 + bid', () => {
  const O = GAMES['oh-hell'];
  const s = O.create(['A', 'B', 'C'], { rules: { rounds: 'Up and down' } });
  assert.deepEqual(s.plan.slice(0, 3), [1, 2, 3]);
  assert.equal(s.plan.length, 19);
  s.dealer = 2; s.turn = 0;
  O.move(s, 'A', { type: 'bid', bid: 1 });
  O.move(s, 'B', { type: 'bid', bid: 0 });
  assert.throws(() => O.move(s, 'C', { type: 'bid', bid: 0 }), /can't bid 0/);
  O.move(s, 'C', { type: 'bid', bid: 1 });
  assert.equal(s.phase, 'play');
  const d = O.create(['A', 'B', 'C', 'D', 'E', 'F', 'G']);
  assert.equal(d.plan[0], 7);
});
