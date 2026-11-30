'use strict';
const assert = require('assert');
const hf = require('../games/hand-and-foot');
const R = require('../public/games/handfoot-rules');
let nid = 9000;
const C = (r, s = 'S') => ({ id: nid++, r, s });
const J = () => C(0, 'J');

// --- rules ---
assert.strictEqual(hf.buildDeck().length, 162);
assert.strictEqual(hf.buildDeck().filter((c) => c.r === 0).length, 6);
assert.deepStrictEqual([J(), C(2), C(1), C(13), C(8), C(7), C(4), C(3, 'C')].map(R.cardValue), [50, 20, 20, 10, 10, 5, 5, 5]);
assert.strictEqual(R.penalty(C(3, 'H')), 500);
assert.strictEqual(R.penalty(C(3, 'S')), 5);
assert(R.checkMeld([C(9), C(9), C(9)]), 'three naturals');
assert(R.checkMeld([C(9), C(9), C(2)]), 'two naturals and a wild');
assert(!R.checkMeld([C(9), C(2), J()]), 'wilds may not match or outnumber naturals');
assert(!R.checkMeld([C(9), C(9), C(2), J()]), 'two and two');
assert(R.checkMeld([C(9), C(9), C(9), C(2), J()]));
assert(!R.checkMeld([C(9), C(9)]), 'too short');
assert(!R.checkMeld([C(9), C(9), C(10)]), 'mixed ranks');
assert(!R.checkMeld([C(3), C(3), C(3)]), 'threes cannot be melded');
assert(!R.checkMeld([C(2), C(2), J()]), 'no all-wild melds');
assert(!R.checkMeld(Array.from({ length: 8 }, () => C(9))), 'more than seven');
const clean = R.checkMeld(Array.from({ length: 7 }, () => C(9)));
assert(R.isBook(clean) && R.isClean(clean));
const dirty = R.checkMeld([C(9), C(9), C(9), C(9), C(2), C(2), J()]);
assert(R.isBook(dirty) && !R.isClean(dirty));
assert(!R.addTo(clean, [C(9)]), 'a finished book takes nothing');
const m = R.checkMeld([C(9), C(9), C(9)]);
assert(R.addTo(m, [C(9), C(2)]) && !R.addTo(m, [C(10)]) && !R.addTo(m, [C(2), C(2), J()]) && !R.addTo(m, []));
assert.strictEqual(R.meldValue(dirty.cards), 40 + 40 + 50);
assert.strictEqual(R.describeMeld(dirty), 'Nines book, dirty');
assert.strictEqual(R.describeMeld(R.checkMeld([C(13), C(13), C(2)])), 'Kings, 3 cards, 1 wild');

// --- helpers ---
function check(s) {
  const all = [...s.stock, ...s.discard, ...Object.values(s.hands).flat(), ...Object.values(s.feet).flat(), ...Object.values(s.melds).flat().flatMap((x) => x.cards)];
  assert.strictEqual(all.length, 162, 'card count');
  assert.strictEqual(new Set(all.map((c) => c.id)).size, 162, 'no duplicated cards');
  for (const p of s.players) {
    for (const x of s.melds[p]) assert(R.checkMeld(x.cards), 'invalid meld on the table');
    const openRanks = s.melds[p].filter((x) => !R.isBook(x)).map((x) => x.r);
    assert.strictEqual(new Set(openRanks).size, openRanks.length, 'one open meld per rank');
    if (s.inFoot[p]) assert.strictEqual(s.feet[p].length, 0);
  }
}
// Player1 to move, holding exactly `hand`. Everything else is reshuffled around it.
function rig(hand, opts = {}) {
  const s = hf.create(['Player1', 'Player2']);
  const all = [...s.stock, ...s.discard, ...s.hands.Player1, ...s.hands.Player2, ...s.feet.Player1, ...s.feet.Player2];
  const take = (r, red) => all.splice(all.findIndex((c) => c.r === r && (red === undefined || R.isRed(c) === red)), 1)[0];
  s.hands.Player1 = hand.map((r) => (Array.isArray(r) ? take(r[0], r[1]) : take(r)));
  s.feet.Player1 = (opts.foot || [5, 5, 6, 6, 8, 8, 10, 10, 12, 12, 13]).map((r) => take(r));
  s.hands.Player2 = all.splice(0, 11);
  s.feet.Player2 = all.splice(0, 11);
  s.discard = (opts.pile || [7]).map((r) => take(r));
  const next = (opts.draws || []).map((r) => take(r));
  s.stock = [...all, ...next.reverse()];
  s.turn = 0; s.step = opts.step || 'play'; s.round = opts.round || 0;
  return s;
}
const ids = (s, ranks) => { const used = new Set(); return ranks.map((r) => { const c = s.hands.Player1.find((x) => x.r === r && !used.has(x.id)); used.add(c.id); return c.id; }); };
const mv = (s, a) => hf.move(s, 'Player1', a);

// --- opening minimum, adding, books ---
let s = rig([9, 9, 9, 13, 13, 13, 2, 4, 4, 4, 7, 11]);
check(s);
assert.throws(() => hf.move(s, 'Player2', { type: 'draw' }), /Player1's turn/);
assert.throws(() => mv(s, { type: 'meld', groups: [ids(s, [9, 9, 9])] }), /add up to 50 points\. Those come to 30/);
assert.throws(() => mv(s, { type: 'add', meld: 0, cardIds: ids(s, [9]) }), /first melds/);
assert.throws(() => mv(s, { type: 'meld', groups: [ids(s, [9, 9, 13])] }), /A meld is 3 to 7 cards/);
assert.throws(() => mv(s, { type: 'meld', groups: [ids(s, [9, 9, 9]), ids(s, [9, 9, 9])] }), /two melds/);
assert.strictEqual(s.opened.Player1, false);
mv(s, { type: 'meld', groups: [ids(s, [9, 9, 9]), ids(s, [13, 13, 13])] }); // 60 points
assert.strictEqual(s.opened.Player1, true);
assert.strictEqual(s.melds.Player1.length, 2);
assert.strictEqual(s.hands.Player1.length, 6);
mv(s, { type: 'meld', groups: [ids(s, [4, 4, 4])] }); // no minimum once you're open
assert.throws(() => mv(s, { type: 'add', meld: 0, cardIds: ids(s, [7]) }), /don't fit/);
assert.throws(() => mv(s, { type: 'add', meld: 9, cardIds: ids(s, [2]) }), /isn't on the table/);
mv(s, { type: 'add', meld: 0, cardIds: ids(s, [2]) });
assert.strictEqual(s.melds.Player1[0].cards.length, 4);
check(s);
mv(s, { type: 'discard', cardId: ids(s, [7])[0] });
assert.strictEqual(hf.currentPlayer(s), 'Player2');
assert.strictEqual(s.step, 'draw');
assert.throws(() => hf.move(s, 'Player2', { type: 'discard', cardId: s.hands.Player2[0].id }), /Draw two cards/);
hf.move(s, 'Player2', { type: 'draw' });
assert.strictEqual(s.hands.Player2.length, 13);
assert.throws(() => hf.move(s, 'Player2', { type: 'draw' }), /already drew/);
let v = hf.view(s, 'Player2');
assert.strictEqual(v.feet, undefined); assert.strictEqual(v.stock, undefined); assert.strictEqual(v.hands, undefined);
assert.strictEqual(v.melds.Player1.length, 3);
assert.strictEqual(v.handCounts.Player1, 1);

// second open meld of the same rank is refused; a new one is fine after the book closes
s = rig([9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 13, 13, 13, 5]);
mv(s, { type: 'meld', groups: [ids(s, [9, 9, 9]), ids(s, [13, 13, 13])] });
assert.throws(() => mv(s, { type: 'meld', groups: [ids(s, [9, 9, 9])] }), /Add to that meld instead/);
mv(s, { type: 'add', meld: 0, cardIds: ids(s, [9, 9, 9, 9]) });
assert(R.isBook(s.melds.Player1[0]) && R.isClean(s.melds.Player1[0]));
assert.throws(() => mv(s, { type: 'add', meld: 0, cardIds: ids(s, [9]) }), /book is finished/);
mv(s, { type: 'meld', groups: [ids(s, [9, 9, 9])] });
assert.strictEqual(s.melds.Player1.length, 3);
check(s);

// --- picking up the foot ---
s = rig([9, 9, 9, 13, 13, 13]);
mv(s, { type: 'meld', groups: [ids(s, [9, 9, 9]), ids(s, [13, 13, 13])] }); // melds the whole hand
assert.strictEqual(s.inFoot.Player1, true, 'melding your whole hand picks up the foot');
assert.strictEqual(s.hands.Player1.length, 11);
assert.strictEqual(hf.currentPlayer(s), 'Player1', 'and you keep playing');
s = rig([9, 9, 9, 13, 13, 13, 7]);
mv(s, { type: 'meld', groups: [ids(s, [9, 9, 9]), ids(s, [13, 13, 13])] });
mv(s, { type: 'discard', cardId: ids(s, [7])[0] });
assert.strictEqual(s.inFoot.Player1, true, 'discarding your last hand card picks up the foot');
assert.strictEqual(s.hands.Player1.length, 11);
assert.strictEqual(hf.currentPlayer(s), 'Player2', 'but your turn is over');
check(s);

// --- going out ---
const footGame = (hand, melds) => {
  const g = rig(hand, { foot: [] });
  g.inFoot.Player1 = true; g.opened.Player1 = true;
  const pool = g.stock;
  const take = (r) => pool.splice(pool.findIndex((c) => c.r === r), 1)[0];
  g.melds.Player1 = melds.map((ranks) => R.checkMeld(ranks.map(take)));
  return g;
};
s = footGame([10, 10, 10, 7], [[9, 9, 9, 9, 9, 9, 9]]);
assert.throws(() => mv(s, { type: 'meld', groups: [ids(s, [10, 10, 10])] }), /keep at least two cards/);
s = footGame([10, 10, 10, 7], [[9, 9, 9, 9, 9, 9, 9], [8, 8, 8, 8, 2, 2, 0]]);
assert.strictEqual(hf.view(s, 'Player1').canGoOut.Player1, true);
assert.throws(() => mv(s, { type: 'add', meld: 0, cardIds: ids(s, [7]) }), /book is finished/);
assert.throws(() => mv(s, { type: 'meld', groups: [ids(s, [10, 10, 10, 7])] }), /A meld is 3 to 7 cards/);
s = footGame([10, 10, 10, 7], [[9, 9, 9, 9, 9, 9, 9], [8, 8, 8, 8, 2, 2, 0]]);
mv(s, { type: 'meld', groups: [ids(s, [10, 10, 10])] });
const p2Held = [...s.hands.Player2, ...s.feet.Player2].reduce((a, c) => a + R.penalty(c), 0);
mv(s, { type: 'discard', cardId: ids(s, [7])[0] });
assert.strictEqual(s.round, 1, 'going out ends the round');
let h = s.history[0];
assert.strictEqual(h.outBy, 'Player1');
// Player1: clean 500 + dirty 300 + cards (7 nines = 70; 8,8,8,8,2,2,joker = 40+40+50 = 130; three tens = 30) + 100 out
assert.deepStrictEqual({ clean: h.results.Player1.clean, dirty: h.results.Player1.dirty, melded: h.results.Player1.melded, held: h.results.Player1.held, points: h.results.Player1.points }, { clean: 1, dirty: 1, melded: 230, held: 0, points: 1130 });
assert.strictEqual(h.results.Player2.points, -p2Held, 'everything still in hand and foot counts against you');
assert.strictEqual(h.results.Player2.left.length, 22);
assert.strictEqual(hf.view(s, 'Player1').minimum, 90, 'round 2 needs 90 to open');
assert.strictEqual(s.melds.Player1.length, 0);
check(s);
// without both books you can't discard your last foot card
s = footGame([7], [[9, 9, 9, 9, 9, 9, 9]]);
assert.throws(() => mv(s, { type: 'discard', cardId: ids(s, [7])[0] }), /one clean book and one dirty book/);

// --- picking up the pile ---
s = rig([11, 11, 6, 6, 6, 1, 1, 1], { pile: [5, 8, 8, 4, 12, 13, 10, 9, 11], step: 'draw' });
assert.throws(() => mv(s, { type: 'pickup' }), /once you've laid down your first melds/);
s.opened.Player1 = true;
mv(s, { type: 'pickup' });
assert.strictEqual(s.discard.length, 2, 'only the top seven come off the pile');
assert.strictEqual(s.melds.Player1.length, 1);
assert.strictEqual(s.melds.Player1[0].r, 11);
assert.strictEqual(s.hands.Player1.length, 8 - 2 + 6);
assert.strictEqual(s.step, 'play');
check(s);
s = rig([11, 6, 6, 6], { pile: [11], step: 'draw' }); s.opened.Player1 = true;
assert.throws(() => mv(s, { type: 'pickup' }), /two jacks/);
s = rig([11, 11, 6], { pile: [2], step: 'draw' }); s.opened.Player1 = true;
assert.throws(() => mv(s, { type: 'pickup' }), /blocks the pile/);
s = rig([11, 11, 6], { pile: [3], step: 'draw' }); s.opened.Player1 = true;
assert.throws(() => mv(s, { type: 'pickup' }), /blocks the pile/);

// --- stock runs out: round ends, nobody gets the going-out bonus ---
s = rig([9, 9, 9, 7], { step: 'draw' });
s.discard.push(...s.stock.splice(0));
mv(s, { type: 'draw' });
assert.strictEqual(s.round, 1);
assert.strictEqual(s.history[0].outBy, null);
assert(s.history[0].results.Player1.points < 0);

// --- full games with a simple bot ---
function botTurn(s, p) {
  const round = s.round;
  const live = () => s.status === 'active' && s.round === round;
  const tryMove = (a) => { const d = structuredClone(s); try { hf.move(d, p, a); Object.assign(s, d); return true; } catch { return false; } };
  if (!tryMove({ type: 'pickup' })) hf.move(s, p, { type: 'draw' });
  if (!live()) return;
  for (let pass = 0; pass < 6 && live(); pass++) {
    const hand = s.hands[p];
    const wilds = hand.filter(R.isWild);
    // add to open melds
    for (let i = 0; i < s.melds[p].length && live(); i++) {
      const mel = s.melds[p][i];
      if (R.isBook(mel)) continue;
      const fit = s.hands[p].filter((c) => c.r === mel.r).slice(0, R.BOOK - mel.cards.length);
      if (fit.length) tryMove({ type: 'add', meld: i, cardIds: fit.map((c) => c.id) });
      const w = s.hands[p].find(R.isWild);
      if (w && s.melds[p][i] && !R.isBook(s.melds[p][i]) && s.melds[p][i].cards.length >= 5) tryMove({ type: 'add', meld: i, cardIds: [w.id] });
    }
    if (!live()) return;
    // new melds
    const groups = [];
    const spare = [...wilds];
    for (let r = 1; r <= 13; r++) {
      if (r === 2 || r === 3 || s.melds[p].some((x) => x.r === r && !R.isBook(x))) continue;
      const nat = s.hands[p].filter((c) => c.r === r).slice(0, 7);
      if (nat.length >= 3) groups.push(nat.map((c) => c.id));
      else if (nat.length === 2 && spare.length) groups.push([...nat.map((c) => c.id), spare.pop().id]);
    }
    if (!groups.length || !tryMove({ type: 'meld', groups })) { if (!groups.length || !groups.some((g) => tryMove({ type: 'meld', groups: [g] }))) break; }
  }
  if (!live()) return;
  const hand = s.hands[p];
  const order = [...hand].sort((a, b) => (R.isThree(b) - R.isThree(a)) || (R.isWild(a) - R.isWild(b)) || R.cardValue(a) - R.cardValue(b));
  for (const c of order) if (tryMove({ type: 'discard', cardId: c.id })) return;
  throw new Error(`${p} is stuck with ${hand.length} cards and no legal discard`);
}
let outs = 0, dry = 0, feet = 0, best = -Infinity;
for (let g = 0; g < 40; g++) {
  s = hf.create(['Player1', 'Player2']);
  let n = 0;
  while (s.status === 'active') {
    assert(++n < 3000, 'game never ended');
    const p = hf.currentPlayer(s);
    const before = s.history.length;
    botTurn(s, p);
    if (s.history.length > before) {
      h = s.history[before];
      if (h.outBy) { outs++; assert(h.results[h.outBy].clean >= 1 && h.results[h.outBy].dirty >= 1 && h.results[h.outBy].held === 0); } else dry++;
      for (const q of s.players) { const r = h.results[q]; assert.strictEqual(r.points, r.clean * 500 + r.dirty * 300 + r.melded - r.held + (r.out ? 100 : 0)); }
    } else check(s);
    feet += Object.values(s.inFoot).filter(Boolean).length ? 1 : 0;
  }
  assert.strictEqual(s.history.length, 4);
  const fin = hf.finalScores(s).scores;
  assert(s.winners.every((w) => fin[w] === Math.max(...Object.values(fin))));
  best = Math.max(best, ...Object.values(fin));
}
assert(feet > 0, 'bots should reach their feet');
console.log(`hand and foot tests passed: 40 simulated four-round games (${outs} rounds won by going out, ${dry} ended on an empty stock, best total ${best})`);

// Melds stay sorted: clean books, dirty books, then melds in progress, each fours up to aces.
{
  const hf = require('../games/hand-and-foot');
  const R2 = require('../public/games/handfoot-rules');
  const s = hf.create(['Player1', 'Player2']);
  let id = 5000;
  const run = (r, n, w = 0) => ({ r, cards: [...Array.from({ length: n - w }, () => ({ id: id++, r, s: 'S' })), ...Array.from({ length: w }, () => ({ id: id++, r: 2, s: 'H' }))] });
  s.melds.Player1 = [run(9, 3), run(1, 7), run(5, 7, 2), run(1, 4), run(13, 7), run(6, 3)];
  hf.sortMelds(s);
  const labels = s.melds.Player1.map((m) => `${m.r}${R2.isBook(m) ? (R2.isClean(m) ? 'c' : 'd') : ''}`);
  require('assert').deepStrictEqual(labels, ['13c', '1c', '5d', '6', '9', '1']);
  console.log('hand and foot meld sorting passed');
}
