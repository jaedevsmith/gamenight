'use strict';
// Scrabble: placement rules, scoring (premiums, cross words, bingo, blanks), the dictionary, swaps,
// passes, both ways a game ends, hidden racks, and Claude finishing games at all three levels.
const test = require('node:test');
const assert = require('assert');
const E = require('../games/scrabble');
const R = require('../public/games/scrabble-rules');
const { playTurn } = require('../bots');

// A game with racks we choose. letters: string per player ('?' = blank).
function rigged(racks, opts = {}) {
  const s = E.create(Object.keys(racks), opts);
  s.turn = 0;
  // Put every tile back, then hand out the ones asked for.
  const all = [...s.bag, ...Object.values(s.racks).flat()];
  for (const [p, letters] of Object.entries(racks)) {
    s.racks[p] = [...letters].map((l) => { const i = all.findIndex((t) => t.l === l); assert(i >= 0, `no ${l} left`); return all.splice(i, 1)[0]; });
  }
  s.bag = all;
  return s;
}
const idOf = (s, p, l, skip = 0) => s.racks[p].filter((t) => t.l === l)[skip].id;
// Lay a word for p from its rack: start cell (row, col), direction, letters (blank letters in lowercase after '?:').
function lay(s, p, r, c, dir, word, blanks = {}) {
  const used = {};
  const tiles = [];
  [...word].forEach((l, k) => {
    const at = dir === 'across' ? R.at(r, c + k) : R.at(r + k, c);
    if (s.board[at]) return;
    if (blanks[k]) { tiles.push({ id: idOf(s, p, '?', used['?'] = (used['?'] ?? -1) + 1), at, letter: l }); return; }
    tiles.push({ id: idOf(s, p, l, used[l] = (used[l] ?? -1) + 1), at });
  });
  E.move(s, p, { type: 'play', tiles });
}

test('the board has the classic premium squares', () => {
  const count = (k) => R.PREMIUM.filter((x) => x === k).length;
  assert.deepStrictEqual([count('TW'), count('DW'), count('TL'), count('DL')], [8, 17, 12, 24]);
  assert.strictEqual(R.PREMIUM[R.CENTER], 'DW');
  assert.strictEqual(E.buildBag().length, 100);
});

test('first word: covers the star, two letters or more, double word', () => {
  const s = rigged({ Player1: 'catxyzq', Player2: 'aeiourt' });
  assert.throws(() => lay(s, 'Player1', 0, 0, 'across', 'cat'), /star/);
  assert.throws(() => E.move(s, 'Player1', { type: 'play', tiles: [{ id: idOf(s, 'Player1', 'c'), at: R.CENTER }] }), /two letters/);
  lay(s, 'Player1', 7, 6, 'across', 'cat'); // C on 7,6; A on the star; T on 7,8
  assert.strictEqual(s.points.Player1, (3 + 1 + 1) * 2);
  assert.strictEqual(s.racks.Player1.length, 7, 'drew back up to 7');
  assert.strictEqual(E.currentPlayer(s), 'Player2');
});

test('words are checked, and the honor-system rule turns that off', () => {
  const s = rigged({ Player1: 'xzqcatv', Player2: 'aeiourt' });
  assert.throws(() => lay(s, 'Player1', 7, 6, 'across', 'tac'), /TAC isn't a word/);
  assert.strictEqual(s.racks.Player1.length, 7, 'nothing changed');
  const h = rigged({ Player1: 'xzqcatv', Player2: 'aeiourt' }, { rules: {} });
  assert.strictEqual(h.rules.checkWords, false);
  lay(h, 'Player1', 7, 6, 'across', 'tac');
  assert.strictEqual(h.points.Player1, 10);
  assert.ok(E.isWord('qi') && E.isWord('za') && E.isWord('zyzzyva') && !E.isWord('xqz'));
});

test('placement: one line, no gaps, must join up', () => {
  const s = rigged({ Player1: 'catsdog', Player2: 'dogeare' });
  lay(s, 'Player1', 7, 6, 'across', 'cat');
  const d = idOf(s, 'Player2', 'd'), o = idOf(s, 'Player2', 'o');
  assert.throws(() => E.move(s, 'Player2', { type: 'play', tiles: [{ id: d, at: R.at(0, 0) }, { id: o, at: R.at(0, 1) }] }), /join up/);
  assert.throws(() => E.move(s, 'Player2', { type: 'play', tiles: [{ id: d, at: R.at(8, 6) }, { id: o, at: R.at(9, 7) }] }), /one row or one column/);
  assert.throws(() => E.move(s, 'Player2', { type: 'play', tiles: [{ id: d, at: R.at(8, 8) }, { id: o, at: R.at(10, 8) }] }), /no gaps/);
  assert.throws(() => E.move(s, 'Player2', { type: 'play', tiles: [{ id: d, at: R.at(7, 7) }] }), /taken/);
  assert.throws(() => E.move(s, 'Player1', { type: 'pass' }), /Player2's turn/);
});

test('scoring: premiums only when covered, cross words count, hooks through existing tiles', () => {
  const s = rigged({ Player1: 'catbbmm', Player2: 'srewwvv' });
  lay(s, 'Player1', 7, 6, 'across', 'cat'); // 10
  // Player2 hooks S on the end (7,9): CATS. No premium on 7,9. 3+1+1+1 = 6.
  lay(s, 'Player2', 7, 6, 'across', 'cats');
  assert.strictEqual(s.points.Player2, 6, 'the star is not doubled again');
  assert.deepStrictEqual(s.lastPlay.words.map((w) => w.word), ['cats']);
  const r = R.evaluate(s.board, [{ at: R.at(8, 9), l: 'h', b: false }, { at: R.at(8, 10), l: 'e', b: false }]);
  assert.ok(r.ok);
  // HE across on row 8, plus SH down (S at 7,9 then H at 8,9). 8,9 is plain; 8,10 is plain.
  assert.deepStrictEqual(r.words.map((w) => [w.word, w.score]).sort(), [['he', 5], ['sh', 5]]);
});

test('blanks score zero and need a letter; a 7-tile play is a 50-point bingo', () => {
  const s = rigged({ Player1: 'r?tains', Player2: 'aeioudt' });
  const tiles = [...'retains'].map((l, k) => ({ at: R.at(7, 4 + k) }));
  // blank as E
  const ids = { r: idOf(s, 'Player1', 'r'), a: idOf(s, 'Player1', 'a'), t: idOf(s, 'Player1', 't'), i: idOf(s, 'Player1', 'i'), n: idOf(s, 'Player1', 'n'), s: idOf(s, 'Player1', 's') };
  const blank = idOf(s, 'Player1', '?');
  const play = [ids.r, blank, ids.t, ids.a, ids.i, ids.n, ids.s].map((id, k) => ({ ...tiles[k], id, ...(id === blank ? { letter: 'e' } : {}) }));
  assert.throws(() => E.move(s, 'Player1', { type: 'play', tiles: play.map((t) => (t.id === blank ? { id: t.id, at: t.at } : t)) }), /letter for your blank/);
  E.move(s, 'Player1', { type: 'play', tiles: play });
  // R E(blank) T A I N S on row 7 cols 4-10: 7,7 star DW. letters 1+0+1+1+1+1+1 = 6, x2 = 12, + 50.
  assert.strictEqual(s.points.Player1, 62);
  assert.ok(s.lastPlay.bingo);
  assert.strictEqual(s.board[R.at(7, 5)].b, true);
  assert.strictEqual(s.board[R.at(7, 5)].l, 'e');
});

test('swapping needs 7 in the bag and counts as scoreless; six scoreless turns end it', () => {
  const s = rigged({ Player1: 'qzxjkvw', Player2: 'aeioudt' });
  const before = s.racks.Player1.map((t) => t.id);
  E.move(s, 'Player1', { type: 'exchange', ids: before.slice(0, 3) });
  assert.strictEqual(s.racks.Player1.length, 7);
  assert.ok(before.slice(0, 3).every((id) => !s.racks.Player1.some((t) => t.id === id)), 'swapped tiles went back');
  assert.ok(before.slice(0, 3).every((id) => s.bag.some((t) => t.id === id)));
  assert.throws(() => E.move(s, 'Player2', { type: 'exchange', ids: [12345] }), /own rack/);
  for (let k = 0; k < 5; k++) E.move(s, E.currentPlayer(s), { type: 'pass' });
  assert.strictEqual(s.status, 'finished');
  assert.match(s.endNote, /Nobody could score/);
  const left = (p) => R.rackValue(s.racks[p]);
  assert.strictEqual(s.scores.Player1, -left('Player1'));
  const t = rigged({ Player1: 'aeioudt', Player2: 'aeioudt' });
  t.bag = t.bag.slice(0, 6);
  assert.throws(() => E.move(t, 'Player1', { type: 'exchange', ids: [t.racks.Player1[0].id] }), /7 or more/);
});

test('going out with the bag empty collects everyone else’s tiles', () => {
  const s = rigged({ Player1: 'cat', Player2: 'qzx' });
  s.bag = [];
  lay(s, 'Player1', 7, 6, 'across', 'cat');
  assert.strictEqual(s.status, 'finished');
  assert.strictEqual(s.scores.Player1, 10 + 28);
  assert.strictEqual(s.scores.Player2, -28);
  assert.deepStrictEqual(s.winners, ['Player1']);
  assert.deepStrictEqual(E.finalScores(s), { scores: s.scores, lowWins: false });
});

test('the view hides other racks and the bag order', () => {
  const s = E.create(['Player1', 'Player2', 'Player3']);
  const v = E.view(s, 'Player1');
  assert.strictEqual(v.rack.length, 7);
  assert.ok(!('racks' in v) && !('bag' in v));
  assert.strictEqual(v.unseen.length, 100 - 7);
  assert.strictEqual(JSON.stringify(v).includes(JSON.stringify(s.racks.Player2)), false);
  assert.deepStrictEqual(v.rackCounts, { Player1: 7, Player2: 7, Player3: 7 });
});

test('Claude finishes games at every level, every move legal and checked', () => {
  for (const level of ['easy', 'medium', 'hard']) {
    for (let g = 0; g < 2; g++) {
      let s = E.create(['Claude', 'Claude 2']);
      let turns = 0;
      while (s.status === 'active') {
        const r = playTurn('scrabble', E, s, E.currentPlayer(s), level);
        assert.ok(!r.error, r.error);
        s = r.state;
        assert.ok(++turns < 200, 'game ends');
      }
      const words = s.plays.filter((p) => p.kind === 'play').flatMap((p) => p.words.map((w) => w.word));
      assert.ok(words.every(E.isWord));
      console.log(`  ${level}: ${turns} turns, ${JSON.stringify(s.scores)}`);
    }
  }
});
