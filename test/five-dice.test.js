'use strict';
const assert = require('assert');
const fd = require('../games/five-dice');
const R = require('../public/games/dice-rules');
const blank = () => Object.fromEntries(R.CATEGORIES.map((c) => [c, null]));
const sc = (c, d, card = blank()) => R.score(c, d, card);

assert.strictEqual(sc('threes', [3, 3, 1, 3, 6]), 9);
assert.strictEqual(sc('ones', [2, 3, 4, 5, 6]), 0);
assert.strictEqual(sc('three-kind', [4, 4, 4, 2, 1]), 15);
assert.strictEqual(sc('three-kind', [4, 4, 3, 2, 1]), 0);
assert.strictEqual(sc('four-kind', [6, 6, 6, 6, 2]), 26);
assert.strictEqual(sc('four-kind', [6, 6, 6, 5, 2]), 0);
assert.strictEqual(sc('full-house', [2, 2, 5, 5, 5]), 25);
assert.strictEqual(sc('full-house', [2, 2, 2, 2, 5]), 0);
assert.strictEqual(sc('full-house', [5, 5, 5, 5, 5]), 0, 'five of a kind is not a full house without the joker');
assert.strictEqual(sc('small-straight', [1, 3, 4, 2, 6]), 30);
assert.strictEqual(sc('small-straight', [1, 2, 3, 5, 6]), 0);
assert.strictEqual(sc('small-straight', [3, 4, 5, 6, 6]), 30);
assert.strictEqual(sc('large-straight', [2, 3, 4, 5, 6]), 40);
assert.strictEqual(sc('large-straight', [1, 2, 3, 4, 6]), 0);
assert.strictEqual(sc('five-kind', [4, 4, 4, 4, 4]), 50);
assert.strictEqual(sc('five-kind', [4, 4, 4, 4, 1]), 0);
assert.strictEqual(sc('chance', [1, 2, 3, 4, 6]), 16);
// joker: five 4s with the five-kind box and Fours both used
const used = { ...blank(), 'five-kind': 50, fours: 12 };
assert.strictEqual(sc('full-house', [4, 4, 4, 4, 4], used), 25);
assert.strictEqual(sc('large-straight', [4, 4, 4, 4, 4], used), 40);
assert.strictEqual(sc('large-straight', [4, 4, 4, 4, 4], { ...blank(), 'five-kind': 50 }), 0, 'no joker while Fours is still open');
assert.deepStrictEqual(R.totals({ ...blank(), ones: 3, twos: 6, threes: 9, fours: 12, fives: 15, sixes: 18, chance: 20 }, 100), { upper: 63, bonus: 35, lower: 20, extra: 100, total: 218 });
assert.strictEqual(R.totals({ ...blank(), sixes: 30, fives: 25 }, 0).bonus, 0);
assert.strictEqual(R.CATEGORIES.length, 13);

let s = fd.create(['Player1', 'Player2']);
let p = fd.currentPlayer(s);
let o = s.players.find((q) => q !== p);
assert.throws(() => fd.move(s, o, { type: 'roll' }), /turn/);
assert.throws(() => fd.move(s, p, { type: 'score', category: 'chance' }), /Roll the dice first/);
fd.move(s, p, { type: 'roll', hold: [true, true, true, true, true] }); // holds are ignored on the first roll
assert(s.dice.every((d) => d >= 1 && d <= 6));
assert.strictEqual(s.rollsLeft, 2);
const kept = [...s.dice];
fd.move(s, p, { type: 'roll', hold: [true, false, true, false, true] });
assert.deepStrictEqual([s.dice[0], s.dice[2], s.dice[4]], [kept[0], kept[2], kept[4]], 'held dice stay put');
assert.throws(() => fd.move(s, p, { type: 'roll', hold: [true, true, true, true, true] }), /holding all five/);
fd.move(s, p, { type: 'roll', hold: [] });
assert.throws(() => fd.move(s, p, { type: 'roll' }), /third roll/);
assert.throws(() => fd.move(s, p, { type: 'score', category: 'bogus' }), /isn't a box/);
const expected = R.score('chance', s.dice, s.cards[p]);
fd.move(s, p, { type: 'score', category: 'chance' });
assert.strictEqual(s.cards[p].chance, expected);
assert.strictEqual(fd.currentPlayer(s), o);
assert.deepStrictEqual(s.dice, [0, 0, 0, 0, 0]);
assert.strictEqual(s.rollsLeft, 3);
fd.move(s, o, { type: 'roll' });
fd.move(s, o, { type: 'score', category: 'ones' });
fd.move(s, p, { type: 'roll' });
assert.throws(() => fd.move(s, p, { type: 'score', category: 'chance' }), /already filled/);

// extra five-of-a-kind bonus
s = fd.create(['Player1', 'Player2']); s.turn = 0;
s.cards.Player1['five-kind'] = 50; s.dice = [2, 2, 2, 2, 2]; s.rollsLeft = 1;
fd.move(s, 'Player1', { type: 'score', category: 'twos' });
assert.strictEqual(s.extra.Player1, 100);
assert.strictEqual(s.cards.Player1.twos, 10);
s.turn = 0; s.cards.Player2['five-kind'] = 0; s.turn = 1; s.dice = [3, 3, 3, 3, 3]; s.rollsLeft = 0;
fd.move(s, 'Player2', { type: 'score', category: 'threes' });
assert.strictEqual(s.extra.Player2, 0, 'no bonus if the box was scratched with a zero');

// full games with a greedy bot
let sum = 0, games = 200;
for (let g = 0; g < games; g++) {
  s = fd.create(['Player1', 'Player2']);
  let turns = 0;
  while (s.status === 'active') {
    assert(++turns <= 26);
    p = fd.currentPlayer(s);
    fd.move(s, p, { type: 'roll' });
    for (let r = 0; r < 2; r++) { // keep the most common face
      const counts = {}; for (const d of s.dice) counts[d] = (counts[d] || 0) + 1;
      const face = Number(Object.entries(counts).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0]);
      const hold = s.dice.map((d) => d === face);
      if (hold.every(Boolean)) break;
      fd.move(s, p, { type: 'roll', hold });
    }
    const open = R.CATEGORIES.filter((c) => s.cards[p][c] == null);
    const best = open.sort((a, b) => R.score(b, s.dice, s.cards[p]) - R.score(a, s.dice, s.cards[p]))[0];
    fd.move(s, p, { type: 'score', category: best });
  }
  assert.strictEqual(turns, 26);
  const v = fd.view(s);
  for (const q of s.players) { assert(R.CATEGORIES.every((c) => Number.isInteger(s.cards[q][c]))); assert.strictEqual(v.totals[q].total, fd.finalScores(s).scores[q]); sum += v.totals[q].total; }
  assert(s.winners.every((w) => v.totals[w].total === Math.max(...s.players.map((q) => v.totals[q].total))));
}
console.log(`five dice tests passed: ${games} simulated games, average score ${Math.round(sum / games / 2)}`);
