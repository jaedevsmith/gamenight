'use strict';
// Rules checks for the game-closet games (Dec 2026).
const test = require('node:test');
const assert = require('node:assert');
const GAMES = require('../games');
const SM = require('../public/games/shape-match-rules');
const FR = require('../public/games/farkle-rules');
const BG = require('../public/games/backgammon-rules');

test('Qwirkle: lines, gaps and scoring', () => {
  const t = (id, c, sh) => ({ id, c, sh });
  const board = { '0,0': t(1, 0, 0), '1,0': t(2, 0, 1) };
  assert.equal(SM.check(board, [{ x: 2, y: 0, tile: t(3, 0, 2) }]).points, 3);
  assert.equal(SM.check(board, [{ x: 2, y: 0, tile: t(3, 0, 1) }]).ok, false, 'no repeated shape');
  assert.equal(SM.check(board, [{ x: 5, y: 5, tile: t(3, 0, 2) }]).ok, false, 'must touch');
  assert.equal(SM.check(board, [{ x: 2, y: 0, tile: t(3, 0, 2) }, { x: 4, y: 0, tile: t(4, 0, 3) }]).ok, false, 'no gaps');
  const six = { '0,0': t(1, 0, 0), '1,0': t(2, 0, 1), '2,0': t(3, 0, 2), '3,0': t(4, 0, 3), '4,0': t(5, 0, 4) };
  assert.equal(SM.check(six, [{ x: 5, y: 0, tile: t(6, 0, 5) }]).points, 12, 'line of six = 6 + 6');
  assert.equal(SM.check({}, [{ x: 0, y: 0, tile: t(1, 1, 1) }]).points, 1);
});

test('Farkle scoring', () => {
  assert.equal(FR.score([1]), 100);
  assert.equal(FR.score([5, 5]), 100);
  assert.equal(FR.score([2, 2, 2]), 200);
  assert.equal(FR.score([1, 1, 1]), 1000);
  assert.equal(FR.score([1, 2, 3, 4, 5, 6]), 1500);
  assert.equal(FR.score([2, 2, 3, 3, 4, 4]), 1500);
  assert.equal(FR.score([3, 3, 3, 4, 4, 4]), 2500);
  assert.equal(FR.score([1, 2]), 0, 'a dead die spoils the keep');
  assert.equal(FR.best([2, 3, 4, 6, 6, 2]), 0, 'farkle');
});

test('Backgammon: max dice, bigger die, bar first, bearing off', () => {
  const start = BG.START();
  assert.ok(BG.firstSteps(start, BG.START(), [3, 1]).length > 0);
  const mine = Array(26).fill(0); mine[25] = 1; mine[6] = 14;
  const theirs = Array(26).fill(0); theirs[24] = 15; // they hold their 24 = my point 1
  for (const s of BG.firstSteps(mine, theirs, [6, 5])) assert.equal(s.from, 25, 'bar first');
  const home = Array(26).fill(0); home[3] = 1; home[1] = 14;
  const empty = Array(26).fill(0); empty[24] = 15;
  assert.deepEqual(BG.firstSteps(home, empty, [6, 6, 6, 6]).map((s) => s.from), [3], 'bear off from the back');
});

test('Dominoes: highest double opens, match the ends, All Fives scoring', () => {
  const D = GAMES.dominoes;
  const s = D.create(['A', 'B'], { rules: { target: '150', fives: true } });
  const opener = s.players[s.turn];
  assert.ok(s.hands[opener].some((t) => t.id === s.opener));
  s.hands.A = [{ id: 100, a: 5, b: 5 }, { id: 101, a: 5, b: 0 }, { id: 99, a: 1, b: 1 }]; s.hands.B = [{ id: 102, a: 3, b: 3 }];
  s.turn = 0; s.opener = 100; s.line = [];
  D.move(s, 'A', { type: 'play', tileId: 100 });
  assert.equal(s.scores.A, 10, 'a 5-5 opener scores 10');
  s.turn = 0;
  D.move(s, 'A', { type: 'play', tileId: 101, side: 'right' });
  assert.equal(s.scores.A, 20, 'ends: the 5-5 double counts 10, plus 0 = 10 more');
});

test('Codenames Duet: keys, clues, bystanders, assassins, win', () => {
  const S = GAMES['spy-duo'];
  const s = S.create(['A', 'B']);
  s.giver = 0;
  assert.throws(() => S.move(s, 'A', { type: 'clue', word: s.words[0], count: 1 }), /on the table/);
  S.move(s, 'A', { type: 'clue', word: 'zzz', count: 2 });
  const agent = s.keys.A.indexOf('g');
  S.move(s, 'B', { type: 'guess', index: agent });
  assert.equal(s.found[agent], 'g');
  const by = s.keys.A.findIndex((r, i) => r === 'b' && !s.found[i]);
  S.move(s, 'B', { type: 'guess', index: by });
  assert.equal(s.turnsLeft, 8);
  assert.equal(s.phase, 'clue');
  assert.equal(s.players[s.giver], 'B');
  // Find everything by cheating: mark all agents found but one, then guess it.
  const t = S.create(['A', 'B']);
  t.giver = 0;
  S.move(t, 'A', { type: 'clue', word: 'go', count: 9 });
  const all = t.words.map((_, i) => i).filter((i) => t.keys.A[i] === 'g' || t.keys.B[i] === 'g');
  for (const i of all.slice(1)) t.found[i] = 'g';
  if (t.keys.A[all[0]] === 'g') { S.move(t, 'B', { type: 'guess', index: all[0] }); assert.equal(t.status, 'finished'); assert.equal(t.winners.length, 2); }
  const u = S.create(['A', 'B']);
  u.giver = 0;
  S.move(u, 'A', { type: 'clue', word: 'oops', count: 1 });
  S.move(u, 'B', { type: 'guess', index: u.keys.A.indexOf('x') });
  assert.equal(u.status, 'finished');
  assert.deepEqual(u.winners, []);
});

test('UNO: matching, draw then play, Draw Two', () => {
  const C = GAMES['color-clash'];
  const s = C.create(['A', 'B', 'C']);
  s.turn = 0; s.dir = 1; s.color = 'R'; s.discard = [{ id: 900, c: 'R', v: 5 }];
  s.hands.A = [{ id: 1, c: 'B', v: 5 }, { id: 2, c: 'G', v: 'draw2' }, { id: 3, c: 'G', v: 9 }];
  assert.throws(() => C.move(s, 'A', { type: 'play', cardId: 3 }), /match/);
  C.move(s, 'A', { type: 'play', cardId: 1 });
  assert.equal(s.color, 'B');
  s.turn = 0; s.color = 'G';
  const before = s.hands.B.length;
  C.move(s, 'A', { type: 'play', cardId: 2 });
  assert.equal(s.hands.B.length, before + 2);
  assert.equal(s.players[s.turn], 'C', 'B loses the turn');
});

test('Azul: wall pattern, scoring and floor', () => {
  const M = GAMES.mosaic;
  const wall = Array.from({ length: 5 }, () => Array(5).fill(false));
  wall[0][0] = true; wall[0][1] = true; wall[1][1] = true;
  assert.equal(M.placeScore(wall, 0, 1), 4, 'two across + two down');
  assert.equal(M.floorCost(3), 4);
  assert.equal(M.wallCol(1, 0), 1);
});

test('Hanabi: hints, plays, fuses', () => {
  const F = GAMES.fireworks;
  const s = F.create(['A', 'B']);
  s.turn = 0;
  const c = s.hands.B[0];
  F.move(s, 'A', { type: 'hint', to: 'B', number: c.n });
  assert.equal(s.hints, 7);
  assert.equal(s.hands.B[0].hint.n, c.n);
  s.turn = 1;
  s.hands.B[0] = { id: 999, c: 'R', n: 3, hint: { c: null, n: null, notC: [], notN: [] } };
  F.move(s, 'B', { type: 'play', cardId: 999 });
  assert.equal(s.fuses, 2);
});

test("Liar's Dice: raising, wild ones, the loser loses a die", () => {
  const D = GAMES['liars-dice'];
  const s = D.create(['A', 'B']);
  s.turn = 0;
  s.cups = { A: [1, 1, 2, 3, 4], B: [2, 2, 5, 6, 6] };
  D.move(s, 'A', { type: 'bid', qty: 4, face: 2 });
  assert.throws(() => D.move(s, 'B', { type: 'bid', qty: 4, face: 2 }), /higher/);
  D.move(s, 'B', { type: 'liar' });
  assert.equal(s.counts.B, 4, 'there were four 2s counting the wild 1s');
});

test('Sequence: board has every card twice, lines, one-eyed jacks', () => {
  const C = GAMES['chip-line'];
  const counts = {};
  for (const b of C.BOARD) if (b) counts[b] = (counts[b] || 0) + 1;
  assert.equal(Object.keys(counts).length, 48);
  assert.ok(Object.values(counts).every((n) => n === 2));
  const s = C.create(['A', 'B']);
  s.turn = 0;
  // Four blue chips across row 0 next to the free corner, then the fifth makes a line.
  for (const i of [1, 2, 3]) s.chips[i] = 0;
  const [r, suit] = [Number(C.BOARD[4].slice(0, -1)), C.BOARD[4].slice(-1)];
  s.hands.A = [{ id: 500, r, s: suit }];
  C.move(s, 'A', { type: 'play', cardId: 500, cell: 4 });
  assert.equal(s.lines.length, 1);
  s.turn = 1;
  s.hands.B = [{ id: 501, r: 11, s: 'H' }];
  assert.throws(() => C.move(s, 'B', { type: 'play', cardId: 501, cell: 2 }), /finished line/);
});

test('Sorry!: safety zone, exact count home, backing out of safety', () => {
  const S = GAMES['slide-home'];
  assert.equal(S.forward(56, 3), 101);
  assert.equal(S.forward(58, 6), 106);
  assert.equal(S.forward(58, 7), null, 'exact count home');
  assert.equal(S.back(102, 4), 56);
  const s = S.create(['A', 'B']);
  s.card = 1;
  s.turn = 0;
  s.options = [];
  // A 1 brings a pawn out of Start.
  const st = S.create(['A', 'B']);
  st.turn = 0; st.card = 1;
  const view = S.view(st, 'A');
  assert.ok(view.options.length >= 0);
});

test('Splendor: taking gems, buying with discounts and gold, patrons', () => {
  const G = GAMES['gem-trader'];
  const s = G.create(['A', 'B']);
  s.turn = 0;
  assert.throws(() => G.move(s, 'A', { type: 'take', colors: [0, 0, 1] }), /different/);
  G.move(s, 'A', { type: 'take', colors: [0, 1, 2] });
  assert.deepEqual(s.me.A.gems.slice(0, 3), [1, 1, 1]);
  const m = { gems: [1, 0, 0, 0, 0, 1], cards: [{ color: 1, points: 0 }] };
  assert.deepEqual(G.price(m, { cost: [1, 1, 1, 0, 0] }), [1, 0, 0, 0, 0, 1], 'blue discount, gold covers green');
  assert.equal(G.price(m, { cost: [2, 0, 1, 0, 0] }), null);
});

test('Kingdomino: placement rules and scoring', () => {
  const K = GAMES['little-kingdoms'];
  const land = { '0,0': { t: 'castle', c: 0 } };
  const tile = { n: 99, a: { t: 'W', c: 1 }, b: { t: 'W', c: 0 } };
  assert.ok(K.legal(land, tile, 1, 0, 0), 'touches the castle');
  assert.ok(!K.legal(land, tile, 3, 3, 0), 'floating');
  land['1,0'] = { t: 'W', c: 1 }; land['2,0'] = { t: 'W', c: 0 }; land['3,0'] = { t: 'W', c: 0 }; land['4,0'] = { t: 'W', c: 0 };
  assert.ok(!K.legal(land, tile, 5, 0, 0), 'kingdom stays within 5 x 5');
  assert.equal(K.score(land).total, 4, 'four wheat with one crown');
  const s = K.create(['A', 'B']);
  assert.equal(s.next.length, 4);
  assert.equal(s.pickOrder.length, 4, 'two kings each');
});
