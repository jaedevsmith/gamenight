'use strict';
// Monopoly Deal: the deck, plays per turn, banking, properties and wildcards, rent and payments,
// Just Say No back and forth, the steals, buildings, discarding, winning, and Claude finishing games.
const test = require('node:test');
const assert = require('assert');
const E = require('../games/monopoly-deal');
const R = require('../public/games/monopoly-deal-rules');
const { playTurn } = require('../bots');

// A game where we decide the hands. It's Player1's turn with 0 plays used and nothing pending.
function rig(hands, opts = {}) {
  const players = Object.keys(hands);
  const s = E.create(players);
  const all = [...s.deck, ...s.discard, ...Object.values(s.hands).flat()];
  s.discard = [];
  const pick = (pred) => { const i = all.findIndex(pred); assert(i >= 0, 'card not found'); return all.splice(i, 1)[0]; };
  for (const p of players) s.hands[p] = hands[p].map((f) => pick(f));
  for (const [p, list] of Object.entries(opts.banks || {})) s.banks[p] = list.map((f) => pick(f));
  for (const [p, sets] of Object.entries(opts.sets || {})) s.sets[p] = sets.map(([color, preds]) => ({ color, cards: preds.map((f) => pick(f)), house: null, hotel: null }));
  s.deck = all;
  s.turn = 0; s.plays = 0; s.phase = 'play'; s.pending = null;
  return s;
}
const money = (v) => (c) => c.kind === 'money' && c.value === v;
const prop = (color) => (c) => c.kind === 'property' && c.color === color;
const act = (a) => (c) => c.action === a;
const rent = (colors) => (c) => c.kind === 'rent' && (colors === 'any' ? c.colors.length > 2 : c.colors.length === 2 && c.colors.includes(colors));
const wild = (a, b) => (c) => c.kind === 'wild' && (a === 'any' ? c.colors.length > 2 : c.colors.length === 2 && c.colors.includes(a) && c.colors.includes(b));
const id = (s, p, f) => s.hands[p].find(f).id;

test('the deck: 106 cards, the right mix', () => {
  const d = R.buildDeck();
  const n = (f) => d.filter(f).length;
  assert.strictEqual(d.length, 106);
  assert.deepStrictEqual([n((c) => c.kind === 'money'), n((c) => c.kind === 'property'), n((c) => c.kind === 'wild'), n((c) => c.kind === 'action'), n((c) => c.kind === 'rent')], [20, 28, 11, 34, 13]);
  assert.strictEqual(R.cardsValue(d.filter((c) => c.kind === 'money')), 57);
  assert.strictEqual(n(act('passgo')), 10);
  const s = E.create(['A', 'B', 'C']);
  assert.strictEqual(s.hands[E.currentPlayer(s)].length, 7, 'first player drew 2');
});

test('rent: by count, with buildings on complete sets', () => {
  const set = (color, k, extra = {}) => ({ color, cards: Array.from({ length: k }, () => ({ kind: 'property', color, value: 1 })), house: null, hotel: null, ...extra });
  assert.strictEqual(R.rentFor(set('green', 1)), 2);
  assert.strictEqual(R.rentFor(set('green', 3)), 7);
  assert.strictEqual(R.rentFor(set('darkblue', 2, { house: { value: 3 }, hotel: { value: 4 } })), 15);
  assert.strictEqual(R.rentFor(set('railroad', 4)), 4);
  assert.ok(!R.isComplete({ color: 'brown', cards: [{ kind: 'wild', colors: R.ORDER }, { kind: 'wild', colors: R.ORDER }] }), 'two any-color wilds alone are not a set');
});

test('three plays a turn, then the turn passes; bank and properties', () => {
  const s = rig({ Player1: [money(5), prop('green'), prop('green'), money(1)], Player2: [money(2)] });
  E.move(s, 'Player1', { type: 'bank', card: id(s, 'Player1', money(5)) });
  assert.throws(() => E.move(s, 'Player1', { type: 'bank', card: id(s, 'Player1', prop('green')) }), /Properties can't go in the bank/);
  E.move(s, 'Player1', { type: 'property', card: id(s, 'Player1', prop('green')) });
  assert.throws(() => E.move(s, 'Player2', { type: 'end' }), /Player1's turn/);
  E.move(s, 'Player1', { type: 'property', card: id(s, 'Player1', prop('green')) });
  assert.strictEqual(E.currentPlayer(s), 'Player2', 'third play ended the turn');
  assert.strictEqual(s.sets.Player1[0].cards.length, 2);
  assert.strictEqual(R.cardsValue(s.banks.Player1), 5);
  assert.strictEqual(s.hands.Player2.length, 3, 'Player2 drew 2');
});

test('wildcards need a color, can be moved for free, and the any-color one cannot pay', () => {
  const s = rig({ Player1: [wild('pink', 'orange'), prop('pink'), act('debtcollector')], Player2: [] }, { banks: {}, sets: { Player2: [['orange', [wild('any')]]] } });
  assert.throws(() => E.move(s, 'Player1', { type: 'property', card: id(s, 'Player1', wild('pink', 'orange')) }), /Pick a color/);
  const w = id(s, 'Player1', wild('pink', 'orange'));
  E.move(s, 'Player1', { type: 'property', card: w, color: 'orange' });
  E.move(s, 'Player1', { type: 'move', card: w, color: 'pink' });
  assert.strictEqual(s.plays, 1, 'moving is free');
  E.move(s, 'Player1', { type: 'property', card: id(s, 'Player1', prop('pink')) });
  assert.strictEqual(s.sets.Player1.find((x) => x.color === 'pink').cards.length, 2);
  // Player2 only has an any-color wild: worth nothing, so she pays nothing automatically.
  E.move(s, 'Player1', { type: 'debt', card: id(s, 'Player1', act('debtcollector')), target: 'Player2' });
  assert.strictEqual(s.pending, null);
  assert.match(s.log.join(' '), /Player2 had nothing to pay/);
});

test('rent: everyone pays, choosing cards; property paid goes to the collector; no change', () => {
  const s = rig({ Player1: [rent('red'), act('doublerent')], Player2: [act('justsayno')], Player3: [] },
    { banks: { Player2: [money(5), money(1)], Player3: [money(2)] }, sets: { Player1: [['red', [prop('red'), prop('red')]]], Player3: [['brown', [prop('brown')]]] } });
  E.move(s, 'Player1', { type: 'rent', card: id(s, 'Player1', rent('red')), color: 'red', doubles: [id(s, 'Player1', act('doublerent'))] });
  assert.strictEqual(s.plays, 2);
  assert.strictEqual(s.pending.amount, 6, 'two reds = 3, doubled');
  // Player3 has 2M + a 1M brown: less than 6, no Just Say No, so it all goes automatically.
  assert.strictEqual(s.pending.targets.Player3.stage, 'done');
  assert.deepStrictEqual(E.waitingOn(s), ['Player2']);
  assert.ok(s.sets.Player1.some((x) => x.color === 'brown'), "Player3's brown is on Player1's table");
  assert.throws(() => E.move(s, 'Player2', { type: 'pay', cards: [s.banks.Player2.find(money(1)).id] }), /You owe 6M/);
  E.move(s, 'Player2', { type: 'pay', cards: s.banks.Player2.map((c) => c.id) });
  assert.strictEqual(s.pending, null);
  assert.strictEqual(R.cardsValue(s.banks.Player1), 2 + 5 + 1);
});

test('Just Say No, and saying no back', () => {
  const s = rig({ Player1: [act('debtcollector'), act('justsayno')], Player2: [act('justsayno'), act('justsayno')] }, { banks: { Player2: [money(5)] } });
  E.move(s, 'Player1', { type: 'debt', card: id(s, 'Player1', act('debtcollector')), target: 'Player2' });
  E.move(s, 'Player2', { type: 'sayno', card: id(s, 'Player2', act('justsayno')) });
  assert.deepStrictEqual(E.waitingOn(s), ['Player1'], 'Player1 can answer');
  E.move(s, 'Player1', { type: 'sayno', card: id(s, 'Player1', act('justsayno')) });
  assert.deepStrictEqual(E.waitingOn(s), ['Player2']);
  E.move(s, 'Player2', { type: 'sayno', card: id(s, 'Player2', act('justsayno')) });
  // Player1 is out of Just Say Nos: Player2's stands.
  assert.strictEqual(s.pending, null);
  assert.strictEqual(R.cardsValue(s.banks.Player2), 5);
  assert.strictEqual(s.plays, 1);
});

test('Sly Deal and Forced Deal stay out of complete sets; Deal Breaker takes one, buildings and all', () => {
  const s = rig({ Player1: [act('slydeal'), act('forceddeal'), act('dealbreaker')], Player2: [] },
    { sets: { Player1: [['brown', [prop('brown')]]], Player2: [['darkblue', [prop('darkblue'), prop('darkblue')]], ['green', [prop('green')]]] } });
  s.sets.Player2[0].house = { id: 900, kind: 'action', action: 'house', value: 3, name: 'House' };
  const db = s.sets.Player2[0].cards[0].id;
  assert.throws(() => E.move(s, 'Player1', { type: 'sly', card: id(s, 'Player1', act('slydeal')), target: 'Player2', take: db }), /complete set/);
  const green = s.sets.Player2[1].cards[0].id;
  E.move(s, 'Player1', { type: 'sly', card: id(s, 'Player1', act('slydeal')), target: 'Player2', take: green });
  assert.ok(s.sets.Player1.some((x) => x.color === 'green'), 'no Just Say No: it just happens');
  E.move(s, 'Player1', { type: 'dealbreaker', card: id(s, 'Player1', act('dealbreaker')), target: 'Player2', color: 'darkblue' });
  const taken = s.sets.Player1.find((x) => x.color === 'darkblue');
  assert.ok(taken && taken.house, 'house came along');
  assert.strictEqual(s.sets.Player2.length, 0);
});

test('Forced Deal swaps', () => {
  const s = rig({ Player1: [act('forceddeal')], Player2: [] }, { sets: { Player1: [['brown', [prop('brown')]]], Player2: [['red', [prop('red')]]] } });
  const mine = s.sets.Player1[0].cards[0].id, theirs = s.sets.Player2[0].cards[0].id;
  E.move(s, 'Player1', { type: 'forced', card: id(s, 'Player1', act('forceddeal')), target: 'Player2', take: theirs, give: mine });
  assert.strictEqual(s.sets.Player1[0].color, 'red');
  assert.strictEqual(s.sets.Player2[0].color, 'brown');
});

test('houses and hotels: complete sets only, never railroads; a hotel needs a house', () => {
  const s = rig({ Player1: [act('hotel'), act('house'), act('house')], Player2: [] }, { sets: { Player1: [['brown', [prop('brown'), prop('brown')]], ['railroad', [prop('railroad'), prop('railroad'), prop('railroad'), prop('railroad')]]] } });
  assert.throws(() => E.move(s, 'Player1', { type: 'build', card: id(s, 'Player1', act('hotel')), color: 'brown' }), /with a house/);
  assert.throws(() => E.move(s, 'Player1', { type: 'build', card: id(s, 'Player1', act('house')), color: 'railroad' }), /Railroads/);
  E.move(s, 'Player1', { type: 'build', card: id(s, 'Player1', act('house')), color: 'brown' });
  E.move(s, 'Player1', { type: 'build', card: id(s, 'Player1', act('hotel')), color: 'brown' });
  assert.strictEqual(R.rentFor(s.sets.Player1[0]), 2 + 3 + 4);
});

test('discard down to 7 at the end of the turn', () => {
  const s = rig({ Player1: Array.from({ length: 9 }, () => (c) => c.kind === 'money'), Player2: [] });
  E.move(s, 'Player1', { type: 'end' });
  assert.strictEqual(s.phase, 'discard');
  assert.throws(() => E.move(s, 'Player1', { type: 'discard', cards: [s.hands.Player1[0].id] }), /Pick 2/);
  E.move(s, 'Player1', { type: 'discard', cards: s.hands.Player1.slice(0, 2).map((c) => c.id) });
  assert.strictEqual(s.hands.Player1.length, 7);
  assert.strictEqual(E.currentPlayer(s), 'Player2');
});

test('three complete sets of different colors wins on the spot', () => {
  const s = rig({ Player1: [prop('darkblue')], Player2: [] }, { sets: { Player1: [['brown', [prop('brown'), prop('brown')]], ['utility', [prop('utility'), prop('utility')]], ['darkblue', [prop('darkblue')]]] } });
  E.move(s, 'Player1', { type: 'property', card: id(s, 'Player1', prop('darkblue')) });
  assert.strictEqual(s.status, 'finished');
  assert.deepStrictEqual(s.winners, ['Player1']);
  assert.deepStrictEqual(E.finalScores(s).scores, { Player1: 3, Player2: 0 });
});

test('the view hides other hands and the deck', () => {
  const s = E.create(['Player1', 'Player2', 'Player3']);
  const v = E.view(s, 'Player1');
  assert.ok(!('hands' in v) && !('deck' in v));
  assert.strictEqual(v.hand.length, s.hands.Player1.length);
  assert.deepStrictEqual(Object.keys(v.handCounts), ['Player1', 'Player2', 'Player3']);
});

test('Claude finishes games at every level and table size, cards always add up to 106', () => {
  for (const [n, level] of [[2, 'easy'], [2, 'medium'], [2, 'hard'], [3, 'hard'], [5, 'medium']]) {
    for (let g = 0; g < 4; g++) {
      const names = ['Claude', 'Claude 2', 'Claude 3', 'Claude 4', 'Claude 5'].slice(0, n);
      let s = E.create(names);
      let steps = 0;
      while (s.status === 'active') {
        const r = playTurn('monopoly-deal', E, s, E.waitingOn(s)[0], level);
        assert.ok(!r.error, r.error);
        s = r.state;
        assert.ok(++steps < 3000);
      }
      const all = [...s.deck, ...s.discard, ...Object.values(s.hands).flat(), ...Object.values(s.banks).flat(), ...Object.values(s.sets).flat().flatMap((x) => [...x.cards, x.house, x.hotel].filter(Boolean))];
      assert.strictEqual(new Set(all.map((c) => c.id)).size, 106);
      assert.strictEqual(s.winners.length >= 1, true);
    }
  }
});
