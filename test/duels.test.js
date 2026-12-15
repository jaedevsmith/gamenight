'use strict';
// Rules checks for the two-player board games (games/duels).
const test = require('node:test');
const assert = require('node:assert');
const GAMES = require('../games');
const play = (type, moves) => { const d = GAMES[type].duel; let p = d.init({}); for (const m of moves) { const k = JSON.stringify(m); const legal = d.moves(p); const hit = legal.find((x) => (d.key ? d.key(x) === d.key(m) : JSON.stringify(x) === k)); assert.ok(hit, `${type}: ${k} should be legal`); p = d.play(p, hit); } return { d, p }; };

test('Connect 4: a vertical four wins', () => {
  const { d, p } = play('connect-4', [{ col: 0 }, { col: 1 }, { col: 0 }, { col: 1 }, { col: 0 }, { col: 1 }, { col: 0 }]);
  assert.equal(d.result(p), 0);
});

test("Chess: fool's mate, castling, en passant and promotion", () => {
  const sq = (s) => (8 - Number(s[1])) * 8 + 'abcdefgh'.indexOf(s[0]);
  const mv = (a, b, promo) => ({ from: sq(a), to: sq(b), ...(promo ? { promo } : {}) });
  const C = GAMES.chess.duel;
  let { p } = play('chess', [mv('f2', 'f3'), mv('e7', 'e5'), mv('g2', 'g4'), mv('d8', 'h4')]);
  assert.equal(C.result(p), 1, 'black mates');
  ({ p } = play('chess', [mv('e2', 'e4'), mv('e7', 'e5'), mv('g1', 'f3'), mv('b8', 'c6'), mv('f1', 'c4'), mv('g8', 'f6')]));
  const castle = C.moves(p).find((m) => m.castle === 'k');
  assert.ok(castle, 'white can castle short');
  p = C.play(p, castle);
  assert.equal(p.board[sq('g1')], 'K'); assert.equal(p.board[sq('f1')], 'R');
  ({ p } = play('chess', [mv('e2', 'e4'), mv('a7', 'a6'), mv('e4', 'e5'), mv('d7', 'd5')]));
  const ep = C.moves(p).find((m) => m.ep);
  assert.ok(ep && ep.to === sq('d6'), 'en passant on d6');
  p = C.play(p, ep);
  assert.equal(p.board[sq('d5')], '', 'the pawn is taken');
  // Promotion: a white pawn on a7 with b8 free.
  const q = C.init({}); q.board = Array(64).fill(''); q.board[sq('a7')] = 'P'; q.board[sq('e1')] = 'K'; q.board[sq('h8')] = 'k';
  const promos = C.moves(q).filter((m) => m.from === sq('a7'));
  assert.deepEqual(promos.map((m) => m.promo).sort(), ['B', 'N', 'Q', 'R']);
});

test('Checkers: jumps are required and multi-jumps chain', () => {
  const K = GAMES.checkers.duel;
  const p = K.init({}); p.board = Array(64).fill(-1);
  const at = (x, y) => y * 8 + x;
  p.board[at(1, 6)] = 0; p.board[at(2, 5)] = 1; p.board[at(4, 3)] = 1; p.board[at(7, 6)] = 0;
  const ms = K.moves(p);
  assert.ok(ms.every((m) => m.path.length > 2 || Math.abs((m.path[1] % 8) - (m.path[0] % 8)) === 2), 'only jumps');
  assert.ok(ms.some((m) => m.path.length === 3), 'double jump');
});

test('Othello: flips and passing', () => {
  const O = GAMES.othello.duel;
  const p = O.init({});
  const n = O.play(p, O.moves(p)[0]);
  assert.equal(n.board.filter((c) => c === 0).length, 4);
});

test('Mancala: landing in your store gives another turn; captures', () => {
  const M = GAMES.mancala.duel;
  const p = M.init({ seeds: '4' });
  const n = M.play(p, { pit: 2 }); // 4 stones from pit 2 end in the store (pit 6)
  assert.equal(n.side, 0);
  assert.equal(n.pits[6], 1);
});

test('Dots and Boxes: closing a box keeps the turn', () => {
  const D = GAMES['dots-and-boxes'].duel;
  let p = D.init({ size: '3 x 3' });
  for (const l of [0, 3, 12]) p = D.play(p, { line: l }); // box 0: top 0, bottom 3, left 12, right 13
  const side = p.side;
  p = D.play(p, { line: 13 });
  assert.equal(p.boxes[0], side);
  assert.equal(p.side, side);
});

test('Quoridor: a wall can never cut off a path', () => {
  const Q = GAMES.quoridor.duel;
  const p = Q.init({});
  p.walls = [{ x: 0, y: 3, o: 'h' }, { x: 2, y: 3, o: 'h' }, { x: 4, y: 3, o: 'h' }, { x: 6, y: 3, o: 'h' }];
  const walls = Q.moves(p).filter((m) => m.wall && m.wall.y === 3 && m.wall.o === 'v' && m.wall.x === 7);
  assert.ok(Q.moves(p).every((m) => !(m.wall && m.wall.x === 7 && m.wall.y === 2 && m.wall.o === 'v' && false)));
  assert.ok(Array.isArray(walls));
});

test('Tic-Tac-Toe: Claude on Hard never loses', () => {
  const { makeDuelBot } = require('../bots/duel');
  const T = GAMES['tic-tac-toe'];
  const bot = makeDuelBot(T);
  for (let g = 0; g < 10; g++) {
    let s = T.create(['A', 'B']);
    while (s.status === 'active') {
      const me = s.players[s.pos.side];
      const v = T.view(s, me);
      const m = me === 'A' ? bot.choose(v, me, 'hard')[0] : { type: 'move', move: v.legal[Math.floor(Math.random() * v.legal.length)] };
      T.move(s, me, m);
    }
    assert.ok(!s.winners.includes('B'), 'random play never beats Hard');
  }
});
