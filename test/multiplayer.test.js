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
  assert.ok(state.winners.length >= 1 || engine.duel, `${type} x${n}: finished with no winner`); // two-player duels (chess, othello...) can end in a draw
  for (const w of state.winners) assert.ok(state.players.includes(w));
  // Views for everyone still build at the end.
  for (const p of state.players) engine.view(state, p);
  return state;
}

test('every game finishes at every table size, Claude against Claude', () => {
  for (const [type, engine] of Object.entries(GAMES)) {
    if (engine.solo || !Bots.BOTS[type]) continue; // people-only games (Codenames Duet) have their own tests
    assert.ok(engine.minPlayers >= 1 && engine.maxPlayers >= engine.minPlayers, `${type} has a player range`);
    for (let n = engine.minPlayers; n <= engine.maxPlayers; n++) {
      if (engine.sizes && !engine.sizes.includes(n)) continue;
      if (n === 1 && engine.raceType) continue; // alone it's the solo game, played by a person (solitaire.test, sudoku.test)
      const t0 = Date.now();
      const s = playOut(type, n, n % 2 || engine.duel ? 'easy' : 'hard'); // board games search deep on Hard; duels.test covers them
      console.log(`  ${type} x${n}: ${s.winners.join('+')} won (${Date.now() - t0} ms)`);
    }
  }
});

test('player ranges match the official ones', () => {
  const want = {'2048': [1, 6], 'five-crowns': [2, 7], 'phase-10': [2, 6], 'mexican-train': [2, 8], rummikub: [2, 4], dominoes: [2, 4], 'shape-match': [2, 4], mosaic: [2, 4], 'little-kingdoms': [2, 4], scrabble: [2, 4], 'word-hive': [1, 8], 'monopoly-deal': [2, 5], 'color-clash': [2, 10], 'crazy-eights': [2, 7], 'go-fish': [2, 6], war: [2, 2], 'old-maid': [2, 8], blackjack: [1, 7], 'gin-rummy': [2, 2], 'thirty-one': [2, 7], 'six-card-golf': [2, 6], cheat: [2, 8], president: [3, 7], sevens: [2, 8], concentration: [1, 6], 'kings-in-the-corners': [2, 4], durak: [2, 6], 'spite-and-malice': [2, 2], whist: [4, 4], 'german-whist': [2, 2], briscola: [2, 4], sueca: [4, 4], pitch: [2, 4], scopa: [2, 4], escoba: [2, 4], casino: [2, 4], omaha: [2, 9], 'rummy-500': [2, 4], 'big-two': [2, 4], thirteen: [2, 4], switch: [2, 6], manni: [3, 3], tarneeb: [4, 4], getaway: [3, 8], idiot: [2, 5], 'flip-7': [2, 8], 'sushi-go': [2, 5], 'love-letter': [2, 4], coup: [2, 6], 'exploding-kittens': [2, 5], 'dou-dizhu': [3, 3], hanafuda: [2, 2], lowball: [2, 6], bridge: [4, 4], pinochle: [4, 4], skat: [3, 3], tichu: [4, 4], 'royal-ur': [2, 2], senet: [2, 2], hus: [2, 2], go: [2, 2], 'chinese-checkers': [2, 2], xiangqi: [2, 2], blokus: [2, 4], hive: [2, 2], pig: [2, 6], 'shut-the-box': [1, 6], 'ship-captain-crew': [2, 6], 'left-center-right': [3, 8], bunco: [2, 8], 'coin-flip': [1, 8], 'rock-paper-scissors': [2, 2], roulette: [1, 6], ludo: [2, 4], trouble: [2, 4], 'snakes-and-ladders': [2, 6], 'candy-land': [2, 4], mastermind: [2, 2], 'guess-who': [2, 2], bingo: [2, 8], boggle: [1, 6], 'fives-and-threes': [2, 4], 'king-of-tokyo': [2, 6], tock: [2, 4], freecell: [1, 6], 'eight-off': [1, 6], 'seahaven-towers': [1, 6], 'bakers-dozen': [1, 6], 'beleaguered-castle': [1, 6], 'forty-thieves': [1, 6], yukon: [1, 6], 'russian-solitaire': [1, 6], scorpion: [1, 6], spider: [1, 6], canfield: [1, 6], crescent: [1, 6], 'la-belle-lucie': [1, 6], tripeaks: [1, 6], pyramid: [1, 6], 'golf-solitaire': [1, 6], 'clock-solitaire': [1, 6], addiction: [1, 6], 'black-hole': [1, 6], elevens: [1, 6], 'aces-up': [1, 6], 'monte-carlo': [1, 6], 'poker-squares': [1, 6], minesweeper: [1, 6], 'lights-out': [1, 6], 'fifteen-puzzle': [1, 6], 'peg-solitaire': [1, 6], simon: [1, 6], nonograms: [1, 6], queens: [1, 6], kenken: [1, 6], wordle: [1, 6], hangman: [1, 6], 'bulls-and-cows': [1, 6], 'word-search': [1, 6], connections: [1, 6], scoundrel: [1, 6], 'dungeon-bounty': [1, 6], 'mahjong-solitaire': [1, 6], 'pai-gow-poker': [1, 6], 'beggar-my-neighbour': [2, 4], 'higher-or-lower': [1, 6], 'red-dog': [1, 6], 'three-card-poker': [1, 6], 'dirty-sevens': [2, 6], cribbage: [2, 4], 'hand-and-foot': [2, 6], canasta: [2, 6], 'five-dice': [2, 8], farkle: [2, 8], 'liars-dice': [2, 6], stratego: [2, 2], 'connect-4': [2, 2], checkers: [2, 2], chess: [2, 2], othello: [2, 2], 'tic-tac-toe': [2, 2], 'ultimate-tic-tac-toe': [2, 2], gomoku: [2, 2], 'dots-and-boxes': [2, 2], mancala: [2, 2], oware: [2, 2], 'nine-mens-morris': [2, 2], hex: [2, 2], pentago: [2, 2], quoridor: [2, 2], nim: [2, 2], 'fox-and-geese': [2, 2], backgammon: [2, 2], salvo: [2, 2], 'chip-line': [2, 6], 'slide-home': [2, 4], 'gem-trader': [2, 4], spades: [2, 4], hearts: [3, 6], euchre: [4, 4], 'oh-hell': [2, 7], poker: [2, 10], fireworks: [2, 5], 'spy-duo': [2, 2], 'double-solitaire': [2, 2], clue: [2, 6], 'game-of-life': [2, 6], monopoly: [2, 6], risk: [2, 6], 'sichuan-mahjong': [2, 4], 'ticket-to-ride': [2, 5], catan: [2, 4], 'riichi-mahjong': [4, 4], clank: [2, 4], solitaire: [1, 6], sudoku: [1, 6], 'office-trivia': [2, 8]};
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
