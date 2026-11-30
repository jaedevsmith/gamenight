'use strict';
const assert = require('assert');
const sp = require('../games/spades');
const R = require('../public/games/spades-rules');

let nid = 900;
const C = (r, s) => ({ id: nid++, r, s });

// Legal plays
const hand = [C(5, 'H'), C(9, 'S'), C(14, 'S')];
assert.deepStrictEqual(R.legal(hand, 'H', false).map((c) => c.s), ['H'], 'must follow suit');
assert.strictEqual(R.legal(hand, 'D', false).length, 3, 'void: play anything');
assert.deepStrictEqual(R.legal(hand, null, false).map((c) => c.s), ['H'], "can't lead spades unbroken");
assert.strictEqual(R.legal(hand, null, true).length, 3, 'broken: lead anything');
assert.strictEqual(R.legal([C(3, 'S')], null, false).length, 1, 'only spades: may lead them');

// Trick winner
assert.strictEqual(R.trickWinner([{ p: 'A', card: C(10, 'H') }, { p: 'B', card: C(14, 'H') }]), 'B');
assert.strictEqual(R.trickWinner([{ p: 'A', card: C(10, 'H') }, { p: 'B', card: C(14, 'D') }]), 'A', 'off-suit loses');
assert.strictEqual(R.trickWinner([{ p: 'A', card: C(14, 'H') }, { p: 'B', card: C(2, 'S') }]), 'B', 'trump wins');

// Scoring
assert.deepStrictEqual(R.scoreHand(4, 4, 0), { points: 40, made: true, newBags: 0, penalty: 0, bags: 0 });
assert.deepStrictEqual(R.scoreHand(4, 6, 0), { points: 42, made: true, newBags: 2, penalty: 0, bags: 2 });
assert.strictEqual(R.scoreHand(5, 3, 0).points, -50);
assert.strictEqual(R.scoreHand(0, 0, 0).points, 100);
assert.deepStrictEqual(R.scoreHand(0, 2, 0), { points: -100, made: false, newBags: 2, penalty: 0, bags: 2 });
assert.deepStrictEqual(R.scoreHand(3, 6, 8), { points: 33 - 100, made: true, newBags: 3, penalty: 100, bags: 1 }, 'bag penalty');

// Full random games
function check(s) {
  if (s.status !== 'active') return;
  const all = [...Object.values(s.stocks).flat(), ...Object.values(s.hands).flat(), ...Object.values(s.passed).flat(), ...s.trick.map((t) => t.card)];
  const played = s.players.reduce((a, p) => a + s.won[p], 0) * 2;
  assert.strictEqual(all.length + played, 52, 'card count');
  assert.strictEqual(new Set(all.map((c) => c.id)).size, all.length, 'no duplicates');
}
const pick = (a) => a[Math.floor(Math.random() * a.length)];
let hands = 0;
let nilsMade = 0;
for (let g = 0; g < 200; g++) {
  const s = sp.create(['Player1', 'Player2']);
  let guard = 0;
  while (s.status === 'active' && guard++ < 200000) {
    check(s);
    if (s.phase === 'draft') {
      const p = pick(sp.waitingOn(s));
      sp.move(s, p, { type: 'draft', keep: Math.random() < 0.6 });
      continue;
    }
    const p = sp.currentPlayer(s);
    // Wrong player is refused
    assert.throws(() => sp.move(s, s.players.find((x) => x !== p), { type: s.phase === 'bid' ? 'bid' : 'play', bid: 3, cardId: 0 }));
    if (s.phase === 'bid') {
      const sure = s.hands[p].filter((c) => c.r === 14 || (c.s === 'S' && c.r >= 12)).length;
      sp.move(s, p, { type: 'bid', bid: Math.random() < 0.05 ? 0 : Math.max(4, Math.min(7, sure + 4)) });
    } else {
      const h = s.hands[p];
      const led = s.trick.length ? s.trick[0].card.s : null;
      const ok = R.legal(h, led, s.broken);
      const bad = h.find((c) => !ok.includes(c));
      if (bad) assert.throws(() => sp.move(s, p, { type: 'play', cardId: bad.id }), /follow suit|broken/);
      const before = s.history.length;
      sp.move(s, p, { type: 'play', cardId: pick(ok).id });
      if (s.history.length > before) {
        hands++;
        const h2 = s.history[s.history.length - 1];
        for (const q of s.players) {
          const r = h2.results[q];
          if (r.bid === 0 && r.won === 0) nilsMade++;
        }
        assert.strictEqual(s.players.reduce((a, q) => a + h2.results[q].won, 0), 13, '13 tricks a hand');
      }
    }
  }
  assert.strictEqual(s.status, 'finished', 'game finishes');
  assert(Math.max(...Object.values(s.scores)) >= 500);
  const v = sp.view(s, 'Player1');
  assert.strictEqual(v.status, 'finished');
}

// Hidden info: you never see the opponent's hand or their passed cards
{
  const s = sp.create(['Player1', 'Player2']);
  const v = sp.view(s, 'Player1');
  assert(!('hands' in v) && !JSON.stringify(v).includes('"stocks"'));
  assert(v.offer && v.offer.id === s.stocks.Player1[s.stocks.Player1.length - 1].id);
  sp.move(s, 'Player1', { type: 'draft', keep: true });
  assert.strictEqual(sp.view(s, 'Player2').passed.length, 0);
  assert.strictEqual(sp.view(s, 'Player1').passed.length, 1);
  // both draft at the same time
  assert.deepStrictEqual(sp.waitingOn(s).sort(), ['Player1', 'Player2']);
}
console.log(`spades tests passed: 200 random games, ${hands} hands, ${nilsMade} nils made`);
