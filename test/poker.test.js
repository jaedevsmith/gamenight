'use strict';
// Texas Hold'em: hand rankings, blinds and turn order, side pots, short all-ins, hidden cards, and Claude.
const test = require('node:test');
const assert = require('node:assert');
const R = require('../public/games/poker-rules');
const P = require('../games/poker');
const Bots = require('../bots');

const cards = (t) => t.split(' ').map((x, i) => ({ id: 100 + i, r: '--23456789TJQKA'.indexOf(x[0]), s: x[1] }));
const score = (t) => R.evaluate(cards(t)).score;

test('hand rankings and names', () => {
  const ladder = ['AS KD 9C 7H 4S 3D 2C', 'AS AD 9C 7H 4S 3D 2C', 'AS AD 9C 9H 4S 3D 2C', 'AS AD AC 9H 4S 3D 2C', 'AS 2D 3C 4H 5S 9D JC', '6S 7D 8C 9H TS 2D 2C', 'AH 9H 4H 3H 2H KD KC', 'KH KD KC 5S 5H 2D 3C', '7C 7D 7H 7S 2C 3D 4H', '5H 6H 7H 8H 9H 2D 2C', 'AS KS QS JS TS 2H 3D'];
  for (let i = 1; i < ladder.length; i++) assert.ok(score(ladder[i]) > score(ladder[i - 1]), ladder[i]);
  assert.equal(R.describe(R.evaluate(cards('AS 2D 3C 4H 5S 9D JC'))), 'Straight, five high');
  assert.equal(R.describe(R.evaluate(cards('KH KD KC 5S 5H 5D 2C'))), 'Full house, kings full of fives');
  assert.equal(R.describe(R.evaluate(cards('AS KS QS JS TS 2H 3D'))), 'Royal flush');
  // Kickers count; the sixth and seventh cards don't.
  assert.ok(score('AS AD KC 7S 4H 3D 2C') > score('AH AC QC 7S 4H 3D 2C'));
  assert.equal(score('AS AD KC QS JH 3D 2C'), score('AH AC KD QD JC 4D 3C'));
  assert.equal(R.bestFive(cards('AS AD KC QS JH 3D 2C')).length, 5);
});

test('blinds and turn order: three-handed and heads-up', () => {
  const s = P.create(['A', 'B', 'C'], {});
  s.button = 0; s.handNo = 0; s.chips = { A: 1000, B: 1000, C: 1000 }; P.startHand(s);
  assert.deepEqual([s.players[s.sbSeat], s.players[s.bbSeat]], ['B', 'C']);
  assert.equal(P.currentPlayer(s), 'A'); // left of the big blind
  assert.deepEqual([s.bet.B, s.bet.C], [10, 20]);
  const h = P.create(['A', 'B'], {});
  h.button = 0; h.handNo = 0; h.chips = { A: 1000, B: 1000 }; P.startHand(h);
  assert.equal(h.players[h.sbSeat], 'A', 'heads-up the button posts the small blind');
  assert.equal(P.currentPlayer(h), 'A', 'and acts first before the flop');
  P.move(h, 'A', { type: 'call' });
  P.move(h, 'B', { type: 'check' });
  assert.equal(h.street, 'flop');
  assert.equal(P.currentPlayer(h), 'B', 'and last after it');
});

test('raises: minimum size, and a short all-in does not reopen the betting', () => {
  const s = P.create(['A', 'B', 'C'], {});
  s.button = 0; s.handNo = 0; s.chips = { A: 1000, B: 1000, C: 75 }; P.startHand(s); // C is the big blind with 75
  assert.throws(() => P.move(s, 'A', { type: 'raise', to: 30 }), /smallest raise is to 40/);
  P.move(s, 'A', { type: 'raise', to: 60 }); // a raise of 40
  P.move(s, 'B', { type: 'call' });
  P.move(s, 'C', { type: 'allin' }); // to 75: only 15 more, short of a full raise
  assert.equal(s.currentBet, 75);
  assert.equal(P.currentPlayer(s), 'A');
  const v = P.view(s, 'A');
  assert.equal(v.toCall, 15);
  assert.equal(v.canRaise, false);
  assert.throws(() => P.move(s, 'A', { type: 'raise', to: 200 }), /wasn't reopened/);
  P.move(s, 'A', { type: 'call' });
  P.move(s, 'B', { type: 'call' });
  assert.equal(s.street, 'flop');
});

test('side pots: an all-in player can only win what they matched', () => {
  const s = P.create(['A', 'B', 'C'], {});
  s.button = 0; s.handNo = 0; s.chips = { A: 1000, B: 1000, C: 100 }; P.startHand(s);
  // C has the nuts but only 100; B beats A for the side pot.
  s.holes = { A: cards('2C 7D'), B: cards('KC KD'), C: cards('AC AD') };
  // Board, dealt off the end with burns: burn, 3 flop, burn, turn, burn, river.
  const board = cards('AH 9S 4D 8C 3H');
  const burn = cards('5C 5D 5H');
  s.deck = [board[4], burn[2], board[3], burn[1], board[2], board[1], board[0], burn[0]];
  P.move(s, 'A', { type: 'raise', to: 300 });
  P.move(s, 'B', { type: 'call' });
  P.move(s, 'C', { type: 'allin' });
  assert.deepEqual(P.pots(s).map((p) => [p.amount, p.eligible.sort().join('')]), [[300, 'ABC'], [400, 'AB']]);
  for (let i = 0; i < 6; i++) P.move(s, P.currentPlayer(s), { type: 'check' }); // B and A check it down
  const h = s.past[s.past.length - 1];
  assert.deepEqual(h.pots.map((p) => [p.amount, p.winners]), [[300, ['C']], [400, ['B']]]);
  assert.equal(h.net.C, 200);
  assert.equal(h.net.B, 100);
  assert.equal(h.net.A, -300);
  assert.equal(h.shown.C.hand, 'Three aces');
});

test('split pots give the odd chip left of the button', () => {
  const s = P.create(['A', 'B', 'C'], {});
  s.button = 0; s.handNo = 0; s.chips = { A: 1000, B: 1000, C: 1000 }; P.startHand(s);
  s.holes = { A: cards('2C 3D'), B: cards('4C 6D'), C: cards('4D 6C') };
  const board = cards('AH KS QD JC TH'); // everyone plays the board's straight
  const burn = cards('5C 5D 5H');
  s.deck = [board[4], burn[2], board[3], burn[1], board[2], board[1], board[0], burn[0]];
  P.move(s, 'A', { type: 'call' }); P.move(s, 'B', { type: 'raise', to: 41 }); // pot will be odd
  P.move(s, 'C', { type: 'call' }); P.move(s, 'A', { type: 'fold' });
  for (let i = 0; i < 6; i++) P.move(s, P.currentPlayer(s), { type: 'check' });
  const pot = s.past[s.past.length - 1].pots[0];
  assert.equal(pot.amount, 102);
  assert.deepEqual(pot.winners, ['B', 'C']);
  assert.equal(s.past[s.past.length - 1].net.B, 10);
});

test('views hide other hole cards; chips are conserved over random play', () => {
  for (let g = 0; g < 60; g++) {
    const np = 2 + (g % 9);
    const players = 'ABCDEFGHIJ'.slice(0, np).split('');
    const s = P.create(players, { rules: { chips: P.STARTS[g % 3], blinds: P.RISES[g % 3] } });
    const total = s.start * np;
    while (s.status === 'active') {
      const p = P.currentPlayer(s);
      const v = P.view(s, p);
      assert.equal(JSON.stringify(v).includes('"holes"'), false);
      const live = JSON.stringify({ ...v, past: null }); // finished hands may show old cards
      for (const q of players) if (q !== p && s.holes[q].length) assert.ok(!live.includes(JSON.stringify(s.holes[q])), `${q}'s cards leak to ${p}`);
      assert.deepEqual(v.hole, s.holes[p]);
      const r = Math.random();
      const a = v.canRaise && r < 0.25 ? { type: 'raise', to: v.minRaiseTo } : r < 0.33 ? { type: 'allin' } : v.canCheck ? { type: 'check' } : r < 0.5 ? { type: 'fold' } : { type: 'call' };
      try { P.move(s, p, a); } catch { P.move(s, p, v.canCheck ? { type: 'check' } : { type: 'call' }); }
      const sum = players.reduce((x, q) => x + s.chips[q] + (s.status === 'active' ? s.contrib[q] : 0), 0);
      assert.equal(sum, total);
    }
    assert.deepEqual(Object.values(s.place).sort((a, b) => a - b), players.map((_, i) => i + 1));
    assert.equal(s.chips[s.winners[0]], total);
  }
});

test('Claude: Hard beats Easy most of the time heads-up', () => {
  const E = P;
  let hard = 0;
  for (let i = 0; i < 20; i++) {
    let s = E.create(['H', 'E'], {});
    while (s.status === 'active') {
      const p = E.currentPlayer(s);
      const r = Bots.playTurn('poker', E, s, p, p === 'H' ? 'hard' : 'easy');
      assert.equal(r.error, null);
      s = r.state;
    }
    if (s.winners[0] === 'H') hard++;
  }
  assert.ok(hard >= 13, `Hard won ${hard} of 20`);
});
