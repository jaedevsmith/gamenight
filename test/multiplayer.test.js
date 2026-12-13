'use strict';
// Bigger tables (v29): every game at every table size it allows, played to the end by Claude seats,
// plus the partnership rules in Cribbage, Spades and Hand and Foot.
const test = require('node:test');
const assert = require('node:assert');
const GAMES = require('../games');
const Bots = require('../bots');

const SEATS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'];

function playOut(type, n, level = 'hard', maxTurns = 20000) {
  const engine = GAMES[type];
  let state = engine.create(SEATS.slice(0, n), { creator: 'A', rules: { firstTrain: true } });
  let turns = 0;
  while (state.status === 'active' && turns < maxTurns) {
    const due = Bots.waitingOn(engine, state);
    assert.ok(due.length, `${type} x${n}: nobody to move`);
    for (const seat of due) {
      const res = Bots.playTurn(type, engine, state, seat, level);
      assert.equal(res.error, null, `${type} x${n} ${seat}: ${res.error}`);
      state = res.state;
      if (state.status !== 'active') break;
    }
    turns++;
  }
  assert.equal(state.status, 'finished', `${type} x${n} didn't finish in ${maxTurns} turns`);
  assert.ok(state.winners.length >= 1);
  for (const w of state.winners) assert.ok(state.players.includes(w));
  // Views for everyone still build at the end.
  for (const p of state.players) engine.view(state, p);
  return state;
}

test('every game finishes at every table size, Claude against Claude', () => {
  for (const [type, engine] of Object.entries(GAMES)) {
    if (engine.solo) continue;
    assert.ok(engine.minPlayers >= 2 && engine.maxPlayers >= engine.minPlayers, `${type} has a player range`);
    for (let n = engine.minPlayers; n <= engine.maxPlayers; n++) {
      if (engine.sizes && !engine.sizes.includes(n)) continue;
      const t0 = Date.now();
      const s = playOut(type, n, n % 2 ? 'easy' : 'hard');
      console.log(`  ${type} x${n}: ${s.winners.join('+')} won (${Date.now() - t0} ms)`);
    }
  }
});

test('player ranges match the official ones', () => {
  const want = { 'five-crowns': [2, 7], 'phase-10': [2, 6], 'mexican-train': [2, 8], rummikub: [2, 4], scrabble: [2, 4], 'monopoly-deal': [2, 5], cribbage: [2, 4], 'hand-and-foot': [2, 6], canasta: [2, 6], 'five-dice': [2, 8], stratego: [2, 2], spades: [2, 4], poker: [2, 10], solitaire: [1, 1], sudoku: [1, 1] };
  for (const [type, [lo, hi]] of Object.entries(want)) {
    assert.deepEqual([GAMES[type].minPlayers, GAMES[type].maxPlayers], [lo, hi], type);
    if (hi < 10 && !GAMES[type].solo) assert.throws(() => GAMES[type].create(SEATS.slice(0, hi + 1), {}), undefined, `${type} refuses ${hi + 1}`);
  }
});

test('Mexican Train deals 15 / 12 / 10 tiles by table size', () => {
  const MT = GAMES['mexican-train'];
  for (const [n, size] of [[2, 15], [4, 15], [5, 12], [6, 12], [7, 10], [8, 10]]) {
    const s = MT.create(SEATS.slice(0, n), {});
    for (const p of s.players) assert.equal(s.hands[p].length, size, `${n} players`);
  }
});

test('Cribbage: three-handed and four-handed deals, crib of four, partners share a score', () => {
  const C = GAMES.cribbage;
  const s3 = C.create(['A', 'B', 'C']);
  for (const p of s3.players) assert.equal(s3.hands[p].length, 5);
  assert.equal(s3.crib.length, 1, 'one card dealt straight to the crib');
  assert.equal(C.view(s3, 'A').toss, 1);
  // Everyone throws one; then the crib has four and pegging starts left of the dealer.
  while (s3.phase === 'discard') { const p = C.currentPlayer(s3); C.move(s3, p, { type: 'discard', cardIds: [s3.hands[p][0].id] }); }
  assert.equal(s3.crib.length, 4);
  assert.equal(C.currentPlayer(s3), s3.players[(s3.dealer + 1) % 3]);

  const s4 = C.create(['A', 'B', 'C', 'D']);
  assert.deepEqual(s4.teams, [['A', 'C'], ['B', 'D']]);
  assert.throws(() => C.move(s4, C.currentPlayer(s4), { type: 'discard', cardIds: s4.hands[C.currentPlayer(s4)].slice(0, 2).map((c) => c.id) }), /one card/);
  const done = playOut('cribbage', 4);
  assert.equal(done.scores.A, done.scores.C);
  assert.equal(done.scores.B, done.scores.D);
  assert.equal(done.winners.length, 2);
  assert.ok(done.teams.some((t) => t.every((p) => done.winners.includes(p))), 'a whole team wins');
});

test('Cribbage pegging: go passes round the table and the last card pegs 1', () => {
  const C = GAMES.cribbage;
  const s = C.create(['A', 'B', 'C']);
  s.phase = 'peg';
  s.dealer = 2; // C deals, A leads
  s.turn = 0;
  const k = (r, id) => ({ id, r, s: 'S' });
  s.hands = { A: [k(10, 1), k(1, 2)], B: [k(10, 3)], C: [k(10, 4), k(13, 5)] };
  s.count = 0; s.seq = []; s.pegged = []; s.said = [];
  s.kept = { A: [], B: [], C: [] };
  s.starter = k(2, 9);
  C.move(s, 'A', { type: 'play', cardId: 1 }); // 10
  C.move(s, 'B', { type: 'play', cardId: 3 }); // 20
  C.move(s, 'C', { type: 'play', cardId: 4 }); // 30: A can play the ace
  assert.equal(C.currentPlayer(s), 'A');
  C.move(s, 'A', { type: 'play', cardId: 2 }); // 31 for 2
  assert.equal(s.scores.A, 2);
  assert.equal(s.count, 0, 'count resets after 31');
  assert.equal(C.currentPlayer(s), 'C', 'next with cards after A leads (B is out)');
});

test('Spades: cutthroat deals 17 without the two of clubs; partners add bids', () => {
  const S = GAMES.spades;
  const s3 = S.create(['A', 'B', 'C']);
  assert.equal(s3.phase, 'bid');
  for (const p of s3.players) assert.equal(s3.hands[p].length, 17);
  assert.ok(!Object.values(s3.hands).flat().some((c) => c.s === 'C' && c.r === 2));
  const s4 = S.create(['A', 'B', 'C', 'D']);
  for (const p of s4.players) assert.equal(s4.hands[p].length, 13);
  assert.deepEqual(s4.teams, [['A', 'C'], ['B', 'D']]);
  assert.equal(S.view(s4, 'A').partner, 'C');
  const R = require('../public/games/spades-rules');
  // A bids 4 and takes 2, C bids 3 and takes 6: 7 bid, 8 taken, made with one bag.
  assert.deepEqual(R.scoreSide([{ bid: 4, won: 2 }, { bid: 3, won: 6 }], 0).points, 71);
  // A nil made, C bids 5 takes 4: +100 - 50.
  assert.equal(R.scoreSide([{ bid: 0, won: 0 }, { bid: 5, won: 4 }], 0).points, 50);
  // Bags roll over to a penalty.
  assert.equal(R.scoreSide([{ bid: 2, won: 5 }, { bid: 2, won: 1 }], 8).points, 42 - 100);
  const done = playOut('spades', 4);
  assert.equal(done.scores.A, done.scores.C);
  assert.equal(done.winners.length, 2);
});

test('Hand and Foot: partners at four and six share melds; decks scale with players', () => {
  const H = GAMES['hand-and-foot'];
  const s4 = H.create(['A', 'B', 'C', 'D']);
  assert.equal(s4.decks, 5);
  assert.deepEqual(s4.teams, [['A', 'C'], ['B', 'D']]);
  assert.deepEqual(Object.keys(s4.melds).sort(), ['A & C', 'B & D']);
  const v = H.view(s4, 'A');
  assert.equal(v.sideOf.C, 'A & C');
  const s6 = H.create(SEATS.slice(0, 6));
  assert.equal(s6.decks, 7);
  assert.deepEqual(s6.teams, [['A', 'D'], ['B', 'E'], ['C', 'F']]);
  const s3 = H.create(['A', 'B', 'C']);
  assert.equal(s3.teams, null);
  assert.deepEqual(Object.keys(s3.melds).sort(), ['A', 'B', 'C']);
  const done = playOut('hand-and-foot', 4);
  assert.equal(done.scores.A.join(), done.scores.C.join());
});

test('Phase 10: you pick who a Skip hits, never someone already skipped', () => {
  const P = GAMES['phase-10'];
  const s = P.create(['A', 'B', 'C', 'D']);
  const me = P.currentPlayer(s);
  const skip = { id: 999, n: -1, c: 'x' };
  s.hands[me].push(skip);
  s.step = 'play';
  const R = require('../public/games/phase10-rules');
  if (!R.isSkip(skip)) { skip.n = 0; skip.c = 's'; }
  assert.ok(R.isSkip(skip), 'built a skip card');
  const far = s.players[(s.players.indexOf(me) + 2) % 4];
  P.move(s, me, { type: 'discard', cardId: 999, target: far });
  assert.equal(s.skipped[far], true);
  const next = P.currentPlayer(s);
  assert.notEqual(next, far);
  assert.throws(() => P.move(s, next, { type: 'discard', cardId: s.hands[next][0].id, target: far }), /draw|Draw/);
});
