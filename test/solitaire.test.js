'use strict';
const assert = require('assert');
const sol = require('../games/solitaire');

const RED = { H: true, D: true };
function check(s) {
  const all = [...s.stock, ...s.waste, ...Object.values(s.foundations).flat(), ...s.tableau.flat()];
  assert.strictEqual(all.length, 52, 'card count');
  assert.strictEqual(new Set(all.map((c) => c.id)).size, 52, 'no duplicated cards');
  assert(s.stock.every((c) => !c.up) && s.waste.every((c) => c.up));
  for (const [suit, f] of Object.entries(s.foundations)) f.forEach((c, i) => assert(c.s === suit && c.r === i + 1, 'foundation order'));
  for (const pile of s.tableau) {
    if (pile.length) assert(pile[pile.length - 1].up, 'top card of a column is face up');
    let seenUp = false;
    for (let i = 0; i < pile.length; i++) {
      if (pile[i].up) {
        if (seenUp) assert(pile[i - 1].r === pile[i].r + 1 && !!RED[pile[i - 1].s] !== !!RED[pile[i].s], 'face-up cards run down in alternating colors');
        seenUp = true;
      } else assert(!seenUp, 'no face-down card on top of a face-up one');
    }
  }
}

let s = sol.create(['Player1', 'Player2'], { creator: 'Player2' });
assert.deepStrictEqual(s.players, ['Player2'], 'solo game belongs to whoever started it');
assert.deepStrictEqual(s.tableau.map((p) => p.length), [1, 2, 3, 4, 5, 6, 7]);
assert.strictEqual(s.stock.length, 24);
check(s);
assert.throws(() => sol.move(s, 'Player1', { type: 'draw' }), /isn't your game/);
assert.throws(() => sol.move(s, 'Player2', { type: 'undo' }), /Nothing to undo/);
let v = sol.view(s, 'Player2');
assert.strictEqual(v.stock, undefined);
assert.deepStrictEqual(v.tableau.map((p) => [p.down, p.up.length]), [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1]]);
assert.strictEqual(JSON.stringify(v).includes('"up":false'), false, 'face-down cards never leave the server');

// draw, recycle, undo
sol.move(s, 'Player2', { type: 'draw' });
assert.strictEqual(s.waste.length, 1);
sol.move(s, 'Player2', { type: 'undo' });
assert.strictEqual(s.waste.length, 0);
assert.strictEqual(s.stock.length, 24);
const firstCard = s.stock[s.stock.length - 1].id;
for (let i = 0; i < 24; i++) sol.move(s, 'Player2', { type: 'draw' });
assert.strictEqual(s.stock.length, 0);
sol.move(s, 'Player2', { type: 'draw' }); // recycle
assert.strictEqual(s.stock.length, 24);
assert.strictEqual(s.stock[s.stock.length - 1].id, firstCard, 'recycled stock comes back in the same order');
check(s);

// hand-built position for move rules
const K = (r, su, up = true) => ({ r, s: su, up });
function build(tableau, waste = [], found = {}) {
  const st = sol.create(['Player1'], { creator: 'Player1' });
  const all = [...st.stock, ...st.tableau.flat()];
  const take = (c) => { const x = all.splice(all.findIndex((y) => y.r === c.r && y.s === c.s), 1)[0]; x.up = c.up; return x; };
  st.tableau = tableau.map((pile) => pile.map(take));
  while (st.tableau.length < 7) st.tableau.push([]);
  st.waste = waste.map(take);
  st.foundations = { S: [], H: [], D: [], C: [] };
  for (const [su, n] of Object.entries(found)) for (let r = 1; r <= n; r++) st.foundations[su].push(take(K(r, su)));
  st.stock = all.map((c) => ({ ...c, up: false }));
  return st;
}
s = build([[K(9, 'C', false), K(8, 'H')], [K(9, 'S')], [K(13, 'D', false), K(7, 'C')], [], [K(13, 'H'), K(12, 'S')], [K(2, 'D')]], [K(1, 'S'), K(6, 'H')], { D: 1 });
check(s);
const mv = (from, to) => sol.move(s, 'Player1', { type: 'move', from, to });
assert.throws(() => mv({ pile: 'tableau', index: 0, count: 2 }, { pile: 'tableau', index: 1 }), /face-down/);
assert.throws(() => mv({ pile: 'tableau', index: 0, count: 1 }, { pile: 'tableau', index: 3 }), /Only a king/);
assert.throws(() => mv({ pile: 'tableau', index: 2, count: 1 }, { pile: 'tableau', index: 1 }), /alternating colors/);
assert.throws(() => mv({ pile: 'tableau', index: 2, count: 1 }, { pile: 'foundation' }), /can't go up yet/);
assert.throws(() => mv({ pile: 'tableau', index: 9, count: 1 }, { pile: 'tableau', index: 1 }), /no card there/);
assert.throws(() => mv({ pile: 'tableau', index: 1, count: 1 }, { pile: 'tableau', index: 1 }), /isn't somewhere/);
assert.throws(() => mv({ pile: 'tableau', index: 4, count: 2 }, { pile: 'foundation' }), /one card at a time/);
assert.strictEqual(s.moves, 0);
mv({ pile: 'tableau', index: 0, count: 1 }, { pile: 'tableau', index: 1 }); // 8H onto 9S
assert.strictEqual(s.tableau[0][0].up, true, 'card underneath flips');
mv({ pile: 'tableau', index: 2, count: 1 }, { pile: 'tableau', index: 1 }); // 7C onto 8H
mv({ pile: 'waste' }, { pile: 'tableau', index: 1 }); // 6H onto 7C
mv({ pile: 'waste' }, { pile: 'foundation' }); // ace of spades
mv({ pile: 'tableau', index: 5, count: 1 }, { pile: 'foundation' }); // 2D
mv({ pile: 'tableau', index: 4, count: 2 }, { pile: 'tableau', index: 3 }); // K-Q to the empty column
assert.throws(() => mv({ pile: 'tableau', index: 1, count: 4 }, { pile: 'tableau', index: 5 }), /Only a king/);
assert.strictEqual(s.moves, 6);
check(s);
// a card can come back down off a foundation
assert.throws(() => mv({ pile: 'foundation', suit: 'D' }, { pile: 'tableau', index: 1 }), /alternating colors/);
assert.throws(() => mv({ pile: 'foundation', suit: 'C' }, { pile: 'tableau', index: 1 }), /no card there/);
// undo walks back one move at a time
sol.move(s, 'Player1', { type: 'undo' });
assert.strictEqual(s.tableau[4].length, 2);
assert.strictEqual(s.tableau[3].length, 0);
sol.move(s, 'Player1', { type: 'undo' });
assert.strictEqual(s.foundations.D.length, 1);
assert.strictEqual(s.tableau[5].length, 1);
check(s);
// auto sends up everything that fits, in one undoable step
sol.move(s, 'Player1', { type: 'auto' });
assert.strictEqual(s.foundations.D.length, 2);
assert.throws(() => sol.move(s, 'Player1', { type: 'auto' }), /Nothing can go up/);
sol.move(s, 'Player1', { type: 'undo' });
assert.strictEqual(s.foundations.D.length, 1);

// a won game: everything face up in order, auto finishes it
const cols = ['S', 'H', 'D', 'C'].map((su) => Array.from({ length: 13 }, (_, i) => K(13 - i, su)));
s = build([], [], { S: 13, H: 13, D: 13, C: 11 });
assert.strictEqual(sol.home(s), 50);
s.tableau[0] = s.stock.splice(0).map((c) => ({ ...c, up: true })).sort((a, b) => b.r - a.r); // K, Q of clubs
assert.strictEqual(s.tableau[0].length, 2);
sol.move(s, 'Player1', { type: 'move', from: { pile: 'tableau', index: 0, count: 1 }, to: { pile: 'foundation' } });
assert.strictEqual(s.status, 'active');
sol.move(s, 'Player1', { type: 'auto' });
assert.strictEqual(s.status, 'finished');
assert.deepStrictEqual(s.winners, ['Player1']);
assert.strictEqual(sol.view(s, 'Player1').home, 52);
assert.strictEqual(sol.view(s, 'Player1').canUndo, false);
assert.throws(() => sol.move(s, 'Player1', { type: 'draw' }), /over/);
assert.deepStrictEqual(sol.finalScores(s), { scores: { Player1: 2 }, lowWins: true });
assert.strictEqual(cols.length, 4);

// --- fuzz: thousands of random legal and illegal moves never corrupt the layout ---
let legal = 0, wins = 0;
for (let g = 0; g < 60; g++) {
  s = sol.create(['Player1'], { creator: 'Player1' });
  for (let n = 0; n < 500 && s.status === 'active'; n++) {
    const r = Math.random();
    let action;
    if (r < 0.25) action = { type: 'draw' };
    else if (r < 0.3) action = { type: 'undo' };
    else if (r < 0.4) action = { type: 'auto' };
    else {
      const fromT = Math.random() < 0.75;
      const i = Math.floor(Math.random() * 7);
      const ups = s.tableau[i].filter((c) => c.up).length;
      const from = fromT ? { pile: 'tableau', index: i, count: 1 + Math.floor(Math.random() * Math.max(ups, 1)) } : Math.random() < 0.8 ? { pile: 'waste' } : { pile: 'foundation', suit: 'SHDC'[Math.floor(Math.random() * 4)] };
      const to = Math.random() < 0.3 ? { pile: 'foundation' } : { pile: 'tableau', index: Math.floor(Math.random() * 7) };
      action = { type: 'move', from, to };
    }
    const draft = structuredClone(s);
    try { sol.move(draft, 'Player1', action); s = draft; legal++; } catch (e) { assert(!(e instanceof TypeError || e instanceof RangeError), e.stack); }
    check(s);
    assert(s.undo.length <= 60);
  }
  if (s.status === 'finished') wins++;
}
assert(legal > 3000);
console.log(`solitaire tests passed: 60 fuzzed games, ${legal} legal moves applied, layout never corrupted`);
