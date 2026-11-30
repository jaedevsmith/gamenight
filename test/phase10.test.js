'use strict';
const assert = require('assert');
const p10 = require('../games/phase-10');
const R = require('../public/games/phase10-rules');

let nid = 5000;
const N = (n, c = 'r') => ({ id: nid++, n, c });
const W = () => N(0, 'w');
const S = () => N(-1, 's');
const set = (k) => ({ kind: 'set', size: k });
const run = (k) => ({ kind: 'run', size: k });
const color = (k) => ({ kind: 'color', size: k });

// --- groups ---
assert(R.checkGroup(set(3), [N(4), N(4, 'b'), N(4)]), 'set, repeated color ok');
assert(R.checkGroup(set(3), [N(4), W(), W()]), 'set with wilds');
assert(!R.checkGroup(set(3), [W(), W(), W()]), 'all wilds');
assert(!R.checkGroup(set(3), [N(4), N(4), S()]), 'skip in a set');
assert(!R.checkGroup(set(3), [N(4), N(4)]), 'too few');
assert(R.checkGroup(set(3), [N(4), N(4), N(4), N(4)]), 'extra cards allowed');
assert(!R.checkGroup(set(3), [N(4), N(4), N(5)]), 'mixed numbers');
let g = R.checkGroup(run(4), [N(3, 'r'), N(4, 'b'), N(6, 'g'), W()]);
assert(g && g.lo === 3 && g.hi === 6 && g.cards[2].n === 0, 'run with any colors, wild fills the 5');
assert(!R.checkGroup(run(4), [N(3), N(3), N(4), N(5)]), 'repeat in run');
assert(!R.checkGroup(run(4), [N(11), N(12), N(1), N(2)]), 'no wrapping');
g = R.checkGroup(run(4), [N(11), N(12), W(), W()]);
assert(g && g.lo === 9 && g.hi === 12, 'wilds forced below 11-12');
g = R.checkGroup(run(4), [N(5), N(6), W(), W()]);
assert(g && g.lo === 5 && g.hi === 8, 'spare wilds go high');
assert(!R.checkGroup(run(4), [N(2), N(7), W(), W()]), 'gap too wide');
assert(R.checkGroup(color(7), [N(1, 'g'), N(1, 'g'), N(5, 'g'), N(9, 'g'), N(12, 'g'), W(), N(3, 'g')]), 'color group');
assert(!R.checkGroup(color(7), [N(1, 'g'), N(1, 'g'), N(5, 'g'), N(9, 'g'), N(12, 'g'), W(), N(3, 'y')]), 'mixed colors');

// --- hits ---
const s4 = R.checkGroup(set(3), [N(4), N(4), N(4)]);
assert(R.hit(s4, N(4, 'y')) && R.hit(s4, W()) && !R.hit(s4, N(5)) && !R.hit(s4, S()));
const r36 = R.checkGroup(run(4), [N(3), N(4), N(5), N(6)]);
assert(R.hit(r36, N(2)).lo === 2 && R.hit(r36, N(7)).hi === 7 && !R.hit(r36, N(9)) && !R.hit(r36, N(4)));
assert(R.hit(r36, W(), 'low').lo === 2 && R.hit(r36, W(), 'high').hi === 7 && R.hit(r36, W()).hi === 7);
const top = R.checkGroup(run(4), [N(9), N(10), N(11), N(12)]);
assert(R.hit(top, W(), 'high').lo === 8, 'wild falls back to the low end at 12');
assert(!R.hit(R.checkGroup(run(12), Array.from({ length: 12 }, (_, i) => N(i + 1))), W()), 'full run takes nothing');
const cg = R.checkGroup(color(7), Array.from({ length: 7 }, (_, i) => N(i + 1, 'b')));
assert(R.hit(cg, N(9, 'b')) && !R.hit(cg, N(9, 'r')));
assert.deepStrictEqual([N(3), N(10), W(), S()].map(R.points), [5, 10, 25, 15]);
assert.strictEqual(R.describePhase(2), 'set of 3 and run of 4');
assert.strictEqual(R.describePhase(8), '7 cards of one color');

// --- deck ---
const deck = p10.buildDeck();
assert.strictEqual(deck.length, 108);
assert.strictEqual(deck.filter(R.isWild).length, 8);
assert.strictEqual(deck.filter(R.isSkip).length, 4);

// --- helpers to rig hands while keeping all 108 cards in play ---
function give(s, p, specs) {
  // Swap cards so player p holds cards matching specs ([n, c] with c optional) at the front of their hand.
  const hand = s.hands[p];
  const got = [];
  for (const [n, c] of specs) {
    const match = (x) => x.n === n && (!c || x.c === c) && !got.includes(x);
    let card = hand.find(match);
    if (!card) {
      const pile = [s.deck, ...s.players.filter((q) => q !== p).map((q) => s.hands[q])].find((arr) => arr.some(match));
      assert(pile, `no ${n}${c || ''} available`);
      const give = hand.find((x) => !got.includes(x));
      card = pile.find(match);
      pile[pile.indexOf(card)] = give;
      hand[hand.indexOf(give)] = card;
    }
    got.push(card);
  }
  return got.map((x) => x.id);
}
function check(s) {
  const all = [...s.deck, ...s.discard, ...Object.values(s.hands).flat(), ...Object.values(s.laid).flatMap((l) => (l || []).flatMap((gr) => gr.cards))];
  assert.strictEqual(all.length, 108, 'card count');
  assert.strictEqual(new Set(all.map((c) => c.id)).size, 108, 'no duplicated cards');
}

// --- turn rules ---
let s = p10.create(['Player1', 'Player2']);
assert(!R.isSkip(s.discard[0]), 'skip never starts the discard pile');
let p = p10.currentPlayer(s);
let o = s.players.find((q) => q !== p);
assert.throws(() => p10.move(s, o, { type: 'draw' }), /turn/);
assert.throws(() => p10.move(s, p, { type: 'discard', cardId: s.hands[p][0].id }), /Draw/);
p10.move(s, p, { type: 'draw', from: 'deck' });
assert.throws(() => p10.move(s, p, { type: 'draw' }), /already/);
assert.strictEqual(s.hands[p].length, 11);
// bad phase attempts
let a = give(s, p, [[7], [7], [7], [9], [9], [2]]);
assert.throws(() => p10.move(s, p, { type: 'lay', groups: [a.slice(0, 3)] }), /Bad move/);
assert.throws(() => p10.move(s, p, { type: 'lay', groups: [a.slice(0, 3), a.slice(0, 3)] }), /two groups/);
assert.throws(() => p10.move(s, p, { type: 'lay', groups: [a.slice(0, 3), a.slice(3, 6)] }), /isn't a set of 3/);
assert.throws(() => p10.move(s, p, { type: 'lay', groups: [a.slice(0, 3), [1e6, 1e6 + 1, 1e6 + 2]] }), /isn't in your hand/);
assert.throws(() => p10.move(s, p, { type: 'hit', owner: p, group: 0, cardId: a[5] }), /Lay down your own phase/);
assert.strictEqual(s.hands[p].length, 11);
// lay phase 1, then hit, then skip the opponent
a = give(s, p, [[7], [7], [7], [9], [9], [0], [7], [-1], [3]]);
p10.move(s, p, { type: 'lay', groups: [a.slice(0, 3), a.slice(3, 6)] });
assert.strictEqual(s.laid[p].length, 2);
assert.strictEqual(s.hands[p].length, 5);
assert.throws(() => p10.move(s, p, { type: 'lay', groups: [[], []] }), /already laid/);
assert.throws(() => p10.move(s, p, { type: 'hit', owner: p, group: 0, cardId: a[8] }), /doesn't fit/);
assert.throws(() => p10.move(s, p, { type: 'hit', owner: o, group: 0, cardId: a[6] }), /isn't on the table/);
p10.move(s, p, { type: 'hit', owner: p, group: 0, cardId: a[6] });
assert.strictEqual(s.laid[p][0].cards.length, 4);
check(s);
p10.move(s, p, { type: 'discard', cardId: a[7] }); // Skip
assert.strictEqual(p10.currentPlayer(s), p, 'with two players a Skip gives you another turn');
assert.strictEqual(s.skipped[o], false);
assert.throws(() => p10.move(s, p, { type: 'draw', from: 'discard' }), /can't pick up a Skip/);
p10.move(s, p, { type: 'draw', from: 'deck' });
p10.move(s, p, { type: 'discard', cardId: s.hands[p].find((c) => !R.isSkip(c)).id });
assert.strictEqual(p10.currentPlayer(s), o);
// opponent can hit on p's phase only after laying their own
p10.move(s, o, { type: 'draw', from: 'deck' });
const seven = give(s, o, [[7]])[0];
assert.throws(() => p10.move(s, o, { type: 'hit', owner: p, group: 0, cardId: seven }), /Lay down your own phase/);
const v = p10.view(s, o);
assert.strictEqual(JSON.stringify(v).includes('"deck"'), false);
assert.strictEqual(v.hands, undefined);
assert.strictEqual(v.laid[p].length, 2);

// --- going out ends the round and scores it ---
s = p10.create(['Player1', 'Player2']);
p = p10.currentPlayer(s); o = s.players.find((q) => q !== p);
p10.move(s, p, { type: 'draw', from: 'deck' });
a = give(s, p, [[5], [5], [5], [8], [8], [8], [5], [8], [5], [8], [1]]);
p10.move(s, p, { type: 'lay', groups: [a.slice(0, 3), a.slice(3, 6)] });
for (const [i, grp] of [[6, 0], [7, 1], [8, 0], [9, 1]]) p10.move(s, p, { type: 'hit', owner: p, group: grp, cardId: a[i] });
const oppPoints = s.hands[o].reduce((x, c) => x + R.points(c), 0);
p10.move(s, p, { type: 'discard', cardId: a[10] });
assert.strictEqual(s.round, 1);
assert.deepStrictEqual([s.phase[p], s.phase[o]], [2, 1]);
assert.deepStrictEqual([s.scores[p], s.scores[o]], [0, oppPoints]);
assert.strictEqual(s.history[0].outBy, p);
assert.strictEqual(s.history[0].results[o].left.length, 10);
assert.strictEqual(s.hands[p].length, 10);
assert.strictEqual(s.laid[p], null);
check(s);

// --- a whole game: Player1 is handed each phase, Player2 just draws and discards ---
const PHASE_HANDS = [
  [[[1], [1], [1]], [[2], [2], [2]]],
  [[[1], [1], [1]], [[4], [5], [6], [7]]],
  [[[1], [1], [1], [1]], [[4], [5], [6], [7]]],
  [[[1], [2], [3], [4], [5], [6], [7]]],
  [[[1], [2], [3], [4], [5], [6], [7], [8]]],
  [[[1], [2], [3], [4], [5], [6], [7], [8], [0]]],
  [[[3], [3], [3], [3]], [[9], [9], [9], [0]]],
  [[[1, 'g'], [2, 'g'], [3, 'g'], [4, 'g'], [5, 'g'], [6, 'g'], [0]]],
  [[[6], [6], [6], [6], [6]], [[2], [2]]],
  [[[6], [6], [6], [6], [6]], [[2], [2], [2]]],
];
s = p10.create(['Player1', 'Player2']);
let turns = 0, hits = 0;
while (s.status === 'active') {
  assert(++turns < 3000, 'game never ended');
  p = p10.currentPlayer(s);
  const roundNow = s.round;
  p10.move(s, p, { type: 'draw', from: 'deck' });
  if (p === 'Player1' && !s.laid.Player1) {
    const shape = PHASE_HANDS[s.phase.Player1 - 1];
    const idsFlat = give(s, 'Player1', shape.flat());
    let k = 0;
    const groups = shape.map((grp) => grp.map(() => idsFlat[k++]));
    p10.move(s, 'Player1', { type: 'lay', groups });
    check(s);
    // Then hit until one card is left, pulling cards that fit out of the deck as needed.
    while (s.status === 'active' && s.round === roundNow && s.hands.Player1.length > 1) {
      const fits = (c) => s.laid.Player1.findIndex((gr) => R.hit(gr, c));
      let card = s.hands.Player1.find((c) => fits(c) >= 0);
      if (!card) {
        card = s.deck.find((c) => fits(c) >= 0);
        assert(card, 'nothing in the deck fits');
        const out = s.hands.Player1[0];
        s.deck[s.deck.indexOf(card)] = out;
        s.hands.Player1[0] = card;
      }
      p10.move(s, 'Player1', { type: 'hit', owner: 'Player1', group: fits(card), cardId: card.id });
      hits++;
    }
    if (s.round !== roundNow || s.status !== 'active') continue;
  }
  const hand = s.hands[p];
  if (!hand.length) continue;
  const round = s.round;
  p10.move(s, p, { type: 'discard', cardId: (hand.find((c) => !R.isSkip(c)) || hand[0]).id });
  if (s.round === round && s.status === 'active') check(s);
}
assert.deepStrictEqual(s.winners, ['Player1']);
assert.strictEqual(s.phase.Player1, 11);
assert.strictEqual(s.phase.Player2, 1);
assert.strictEqual(s.history.length, 10);
assert(hits > 10);
assert.strictEqual(s.scores.Player1, 0);
assert.throws(() => p10.move(s, 'Player1', { type: 'draw' }), /over/);
assert.deepStrictEqual(p10.finalScores(s), { scores: s.scores, lowWins: true });
// Runs keep the order they're arranged in when it's a valid run, so a wild can sit on the low end.
{
  const W = { id: 900, n: 0, c: 'w' };
  const r = (id, n) => ({ id, n, c: 'r' });
  const run = (cards) => { const g = R.checkGroup({ kind: 'run', size: 4 }, cards); return g && `${g.lo}-${g.hi}`; };
  assert.strictEqual(run([W, r(901, 5), r(902, 6), r(903, 7)]), '4-7', 'wild in front stands for the 4');
  assert.strictEqual(run([r(901, 5), r(902, 6), r(903, 7), W]), '5-8', 'wild at the end stands for the 8');
  assert.strictEqual(run([r(903, 7), r(901, 5), W, r(902, 6)]), '5-8', 'jumbled order falls back to the default');
  assert.strictEqual(run([W, r(901, 1), r(902, 2), r(903, 3)]), '1-4', "a wild can't stand for 0");
}
console.log(`phase 10 tests passed: full game through all 10 phases in ${s.history.length} rounds`);
