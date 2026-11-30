'use strict';
const assert = require('assert');
const rk = require('../games/rummikub');
const { analyze } = rk;

let nid = 1000;
const T = (n, c) => ({ id: nid++, n, c });
const J = () => T(0, 'j');

// --- set rules ---
assert(analyze([T(7, 'r'), T(7, 'b'), T(7, 'k')]).valid, 'group of 3');
assert(analyze([T(7, 'r'), T(7, 'b'), T(7, 'k'), T(7, 'o')]).valid, 'group of 4');
assert(!analyze([T(7, 'r'), T(7, 'r'), T(7, 'k')]).valid, 'group with repeated color');
assert(!analyze([T(7, 'r'), T(7, 'b')]).valid, 'two tiles');
assert(analyze([T(4, 'b'), T(5, 'b'), T(6, 'b')]).valid, 'run');
assert(!analyze([T(4, 'b'), T(5, 'r'), T(6, 'b')]).valid, 'mixed-color run');
assert(!analyze([T(12, 'b'), T(13, 'b'), T(1, 'b')]).valid, 'no wrapping past 13');
assert(!analyze([T(4, 'b'), T(4, 'b'), T(5, 'b')]).valid, 'repeated number in run');
assert(!analyze([T(7, 'r'), T(7, 'b'), T(7, 'k'), T(7, 'o'), J()]).valid, 'group of 5');
let a = analyze([T(4, 'b'), J(), T(6, 'b')]);
assert(a.valid && a.kind === 'run' && a.value === 15 && a.ordered[1].n === 0, 'joker in the middle counts as 5');
a = analyze([T(12, 'b'), T(13, 'b'), J()]);
assert(a.valid && a.value === 36 && a.ordered[0].n === 0, 'joker has to go below 12-13');
a = analyze([T(5, 'b'), T(6, 'b'), J()]);
assert(a.valid && a.value === 18 && a.ordered[2].n === 0, 'spare joker goes on the high end');
a = analyze([T(9, 'r'), T(9, 'b'), J()]);
assert(a.valid && a.kind === 'group' && a.value === 27);
a = analyze([T(1, 'r'), J(), J()]);
assert(a.valid && a.kind === 'run' && a.value === 6, 'ambiguous set takes the higher value');
assert(analyze(Array.from({ length: 13 }, (_, i) => T(i + 1, 'o'))).valid, 'full 13 run');
assert(!analyze([T(3, 'r'), J(), T(6, 'r')]).valid, 'gap too wide for one joker');

// --- tiles ---
const all = rk.buildTiles();
assert.strictEqual(all.length, 106);
assert.strictEqual(new Set(all.map((t) => t.id)).size, 106);
assert.strictEqual(all.filter((t) => t.n === 0).length, 2);

// --- rigged game for rule enforcement ---
function rig(rackSpecs) {
  // Build a game where Player1 moves first holding exactly the tiles asked for.
  const s = rk.create(['Player1', 'Player2']);
  s.turn = 0;
  const everything = [...s.pool, ...s.racks.Player1, ...s.racks.Player2];
  const take = (n, c) => everything.splice(everything.findIndex((t) => t.n === n && t.c === c), 1)[0];
  s.racks.Player1 = rackSpecs.map(([n, c]) => take(n, c));
  s.racks.Player2 = everything.splice(0, 14);
  s.pool = everything;
  return s;
}
const ids = (s, p, specs) => specs.map(([n, c]) => s.racks[p].find((t) => t.n === n && t.c === c).id);

let s = rig([[10, 'r'], [11, 'r'], [12, 'r'], [3, 'b'], [3, 'k'], [3, 'o'], [5, 'b'], [1, 'r']]);
assert.throws(() => rk.move(s, 'Player2', { type: 'draw' }), /Player1's turn/);
assert.throws(() => rk.move(s, 'Player1', { type: 'play', table: [] }), /at least one/);
assert.throws(() => rk.move(s, 'Player1', { type: 'play', table: [ids(s, 'Player1', [[3, 'b'], [3, 'k'], [3, 'o']])] }), /30 or more\. That's 9/);
assert.throws(() => rk.move(s, 'Player1', { type: 'play', table: [ids(s, 'Player1', [[10, 'r'], [11, 'r'], [5, 'b']])] }), /isn't valid/);
assert.throws(() => rk.move(s, 'Player1', { type: 'play', table: [[s.racks.Player2[0].id, ...ids(s, 'Player1', [[10, 'r'], [11, 'r']])]] }), /isn't yours/);
assert.throws(() => rk.move(s, 'Player1', { type: 'play', table: [[s.pool[0].id, ...ids(s, 'Player1', [[10, 'r'], [11, 'r']])]] }), /isn't yours/);
const run = ids(s, 'Player1', [[10, 'r'], [11, 'r'], [12, 'r']]);
assert.throws(() => rk.move(s, 'Player1', { type: 'play', table: [run, run] }), /twice/);
assert.strictEqual(s.racks.Player1.length, 8, 'rejected moves leave the rack alone');
rk.move(s, 'Player1', { type: 'play', table: [run] }); // 33 points
assert.strictEqual(s.racks.Player1.length, 5);
assert.strictEqual(s.melded.Player1, true);
assert.deepStrictEqual(s.lastPlay, { player: 'Player1', ids: run, changed: [[...run].sort((a, b) => a - b).join(',')] });
assert.strictEqual(rk.currentPlayer(s), 'Player2');

// Player2 hasn't made her first play: she can't build on Player1's run even with a valid result.
s.racks.Player2.push(...s.pool.splice(s.pool.findIndex((t) => t.n === 13 && t.c === 'r'), 1));
const r13 = s.racks.Player2.find((t) => t.n === 13 && t.c === 'r').id;
assert.throws(() => rk.move(s, 'Player2', { type: 'play', table: [[...run, r13]] }), /first play can't touch/);
rk.move(s, 'Player2', { type: 'draw' });
assert.strictEqual(s.lastPlay.player, 'Player1', 'the latest play stays marked after someone draws');
// The drawn tile is flagged for the player who drew it, and nobody else.
const drewId = s.racks.Player2[s.racks.Player2.length - 1].id;
assert.deepStrictEqual(s.lastDrawn, { player: 'Player2', id: drewId });
assert.strictEqual(rk.view(s, 'Player2').lastDrawn, drewId);
assert.strictEqual(rk.view(s, 'Player1').lastDrawn, null);

// Player1, already melded, may add to and rearrange the table, but not pull tiles off it.
const group = ids(s, 'Player1', [[3, 'b'], [3, 'k'], [3, 'o']]);
assert.throws(() => rk.move(s, 'Player1', { type: 'play', table: [group] }), /have to stay/);
assert.throws(() => rk.move(s, 'Player1', { type: 'play', table: [run.slice(0, 2), [run[2], ...group]] }), /valid/);
rk.move(s, 'Player1', { type: 'play', table: [run, group] });
assert.strictEqual(s.table.length, 2);
assert.deepStrictEqual(s.lastPlay.changed, [[...group].sort((a, b) => a - b).join(',')], 'only the new set counts as changed; the untouched run does not');
assert.strictEqual(rk.view(s, 'Player2').lastDrawn, drewId, "still flagged while it's the other player's turn");
// Player2 rearranges: splitting the run and extending it marks both resulting sets as changed. Then her flag clears.
s.melded.Player2 = true;
{
  // Take the tile from the pool, or from a rack if both copies were dealt (otherwise this test failed now and then).
  const give = (n, c) => {
    const tableIds = new Set(s.table.flat().map((t) => t.id));
    const mine = s.racks.Player2.find((t) => t.n === n && t.c === c);
    if (mine) return mine.id;
    for (const src of [s.pool, s.racks.Player1]) {
      const i = src.findIndex((t) => t.n === n && t.c === c && !tableIds.has(t.id));
      if (i < 0) continue;
      const t = src.splice(i, 1)[0];
      s.racks.Player2.push(t);
      return t.id;
    }
    throw new Error(`no ${c}${n} left to give`);
  };
  const r9 = give(9, 'r');
  rk.move(s, 'Player2', { type: 'play', table: [[r9, ...run], group] });
  assert.deepStrictEqual(s.lastPlay.changed, [[r9, ...run].sort((a, b) => a - b).join(',')]);
  assert.deepStrictEqual(s.lastPlay.ids, [r9]);
  assert.strictEqual(s.lastDrawn, null, 'cleared once she has taken her next turn');
}
assert.strictEqual(JSON.stringify(rk.view(s, 'Player2')).includes('pool"'), false, 'view leaks the pool');
assert.strictEqual(rk.view(s, 'Player2').finalRacks, null);
assert.strictEqual(rk.view(s, 'Player2').rack.length, s.racks.Player2.length);

// Going out wins; loser is charged for what they hold.
s = rig([[10, 'r'], [11, 'r'], [12, 'r']]);
const p2Holds = rk.rackPoints(s.racks.Player2);
rk.move(s, 'Player1', { type: 'play', table: [ids(s, 'Player1', [[10, 'r'], [11, 'r'], [12, 'r']])] });
assert.strictEqual(s.status, 'finished');
assert.deepStrictEqual(s.winners, ['Player1']);
assert.strictEqual(s.scores.Player2, -p2Holds);
assert.strictEqual(s.scores.Player1, p2Holds);
assert.throws(() => rk.move(s, 'Player2', { type: 'draw' }), /over/);
assert(rk.view(s, 'Player1').finalRacks.Player2.length === 14);

// Empty pool: two passes in a row end it, fewest points wins.
s = rig([[1, 'r'], [2, 'b']]);
s.racks.Player2 = s.racks.Player2.concat(s.pool.splice(0));
rk.move(s, 'Player1', { type: 'draw' });
assert.strictEqual(s.status, 'active');
rk.move(s, 'Player2', { type: 'draw' });
assert.strictEqual(s.status, 'finished');
assert.deepStrictEqual(s.winners, ['Player1']);
assert.strictEqual(s.scores.Player1, -s.scores.Player2);

// --- full games with a simple bot, checking invariants ---
function combos(arr, k, start = 0, cur = [], out = []) {
  if (cur.length === k) { out.push([...cur]); return out; }
  for (let i = start; i < arr.length; i++) { cur.push(arr[i]); combos(arr, k, i + 1, cur, out); cur.pop(); }
  return out;
}
function botPlay(s, p) {
  const rack = [...s.racks[p]];
  const table = s.table.map((set) => set.map((t) => t.id));
  const fresh = [];
  let points = 0;
  for (;;) { // lay down any valid 3-tile sets from the rack
    const hit = combos(rack, 3).find((c) => analyze(c).valid);
    if (!hit) break;
    points += analyze(hit).value;
    fresh.push(hit.map((t) => t.id));
    for (const t of hit) rack.splice(rack.indexOf(t), 1);
  }
  let placed = fresh.length * 3;
  if (!s.melded[p]) return points >= 30 ? [...table, ...fresh] : null;
  for (const t of [...rack]) { // then tack single tiles onto existing sets
    const i = s.table.findIndex((set, k) => table[k].length === set.length && analyze([...set, t]).valid);
    if (i >= 0) { table[i].push(t.id); rack.splice(rack.indexOf(t), 1); placed++; }
  }
  return placed ? [...table, ...fresh] : null;
}
let wins = 0, stalemates = 0;
for (let g = 0; g < 60; g++) {
  s = rk.create(['Player1', 'Player2']);
  let turns = 0;
  while (s.status === 'active') {
    assert(++turns < 5000, 'game never ended');
    const p = rk.currentPlayer(s);
    const table = botPlay(s, p);
    rk.move(s, p, table ? { type: 'play', table } : { type: 'draw' });
    const everything = [...s.pool, ...s.table.flat(), ...Object.values(s.racks).flat()];
    assert.strictEqual(everything.length, 106, 'tile count');
    assert.strictEqual(new Set(everything.map((t) => t.id)).size, 106, 'no duplicated tiles');
    for (const set of s.table) assert(analyze(set).valid, 'invalid set left on the table');
  }
  if (s.winners.length === 1 && s.racks[s.winners[0]].length === 0) wins++; else stalemates++;
  assert.strictEqual(Object.values(s.scores).reduce((x, y) => x + y, 0), 0, 'scores are zero-sum');
}
assert(wins > 0, 'some games should end by going out');
console.log(`rummikub tests passed: 60 simulated games (${wins} won by going out, ${stalemates} ended on an empty pool)`);
