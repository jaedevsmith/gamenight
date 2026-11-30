'use strict';
const assert = require('assert');
const st = require('../games/stratego');
const R = require('../public/games/stratego-rules');

// --- battles ---
assert.strictEqual(R.battle(10, 9), 'attacker');
assert.strictEqual(R.battle(5, 6), 'defender');
assert.strictEqual(R.battle(4, 4), 'neither');
assert.strictEqual(R.battle(1, 10), 'attacker', 'the spy takes the marshal when it attacks');
assert.strictEqual(R.battle(10, 1), 'attacker', 'the marshal takes the spy');
assert.strictEqual(R.battle(1, 9), 'defender', 'the spy loses to everything else');
assert.strictEqual(R.battle(2, 1), 'attacker', 'even a scout takes the spy');
assert.strictEqual(R.battle(3, 'B'), 'attacker', 'miners defuse bombs');
assert.strictEqual(R.battle(10, 'B'), 'defender', 'everything else blows up');
assert.strictEqual(R.battle(2, 'F'), 'attacker');
assert.strictEqual(R.ARMY.reduce((a, [, n]) => a + n, 0), 40);
// Printed numbers are the classic US ones: Marshal 1 ... Scout 9.
assert.deepStrictEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 'B', 'F'].map(R.label), ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'S', 'B', 'F']);
assert.deepStrictEqual([10, 3, 2, 1, 'B'].map(R.titled), ['Marshal (1)', 'Miner (8)', 'Scout (9)', 'Spy', 'Bomb']);
assert(R.isLake(4, 2) && R.isLake(5, 7) && !R.isLake(4, 4) && !R.isLake(6, 2));

// --- setup ---
const army = () => R.ARMY.flatMap(([rank, n]) => Array(n).fill(rank));
// Front row: scouts and miners, so there is always something that can move.
const layout = () => { const a = army(); const front = [2, 2, 2, 2, 2, 2, 2, 2, 3, 3]; for (const r of front) a.splice(a.indexOf(r), 1); return [...front, ...a]; };
let s = st.create(['Player1', 'Player2']);
assert.deepStrictEqual(st.waitingOn(s), ['Player1', 'Player2'], 'both set up at once');
assert.throws(() => st.move(s, 'Player1', { type: 'move', from: [6, 0], to: [5, 0] }), /Set up your army first/);
assert.throws(() => st.move(s, 'Player1', { type: 'setup', layout: layout().slice(1) }), /all 40/);
assert.throws(() => st.move(s, 'Player1', { type: 'setup', layout: [...layout().slice(1), 10] }), /right pieces/);
assert.throws(() => st.move(s, 'Player1', { type: 'setup', layout: [...layout().slice(1), 'X'] }), /doesn't exist/);
st.move(s, 'Player1', { type: 'setup', layout: layout() });
assert.deepStrictEqual(st.waitingOn(s), ['Player2']);
assert.throws(() => st.move(s, 'Player1', { type: 'setup', layout: layout() }), /already set up/);
assert.strictEqual(st.view(s, 'Player2').board.flat().filter(Boolean).length, 0, "Player1's army is invisible during setup");
assert.strictEqual(s.board[6][0].rank, 2, 'Player1 front row is row 6');
assert.strictEqual(s.board[9][9].owner, 'Player1');
st.move(s, 'Player1', { type: 'unready' });
assert.strictEqual(s.board.flat().filter(Boolean).length, 0);
assert.deepStrictEqual(st.waitingOn(s), ['Player1', 'Player2']);
st.move(s, 'Player1', { type: 'setup', layout: layout() });
const player2 = layout(); { const i = player2.indexOf(10); [player2[i], player2[30]] = [player2[30], player2[i]]; } // just to make the layouts differ
st.move(s, 'Player2', { type: 'setup', layout: player2 });
assert.strictEqual(s.phase, 'play');
assert.strictEqual(s.board[3][9].owner, 'Player2', "Player2's front-left is the board's row 3, col 9");
assert.strictEqual(s.board[3][9].rank, 2);
assert.strictEqual(s.board.flat().filter(Boolean).length, 80);
assert.strictEqual(st.waitingOn(s).length, 1);
assert.throws(() => st.move(s, 'Player1', { type: 'unready' }), /turn|Unknown/);

// --- hidden information ---
let v = st.view(s, 'Player1');
assert(v.board[9][0].rank !== null, 'my own ranks are visible');
assert(v.board.flat().filter((c) => c && !c.mine).every((c) => c.rank === null), "Player2's ranks are hidden");
assert.strictEqual(JSON.stringify(v).includes('"pool"'), false);
assert.strictEqual(v.flip, false);
assert.strictEqual(st.view(s, 'Player2').flip, true);

// --- hand-built positions for movement and battle rules ---
function pos(cells, turn = 'Player1') {
  const g = st.create(['Player1', 'Player2']);
  g.phase = 'play';
  g.ready = { Player1: true, Player2: true };
  for (const [r, c, owner, rank] of cells) g.board[r][c] = { id: g.nextId++, owner, rank, moved: false, known: false };
  g.turn = g.players.indexOf(turn);
  return g;
}
const mv = (g, p, from, to) => st.move(g, p, { type: 'move', from, to });
// Flags and bombs in the corners keep both armies "alive" for the no-moves rule.
const base = [[0, 0, 'Player2', 'F'], [9, 9, 'Player1', 'F'], [0, 9, 'Player2', 2], [9, 0, 'Player1', 2]];
let g = pos([...base, [6, 4, 'Player1', 7], [6, 5, 'Player1', 'B'], [7, 5, 'Player1', 6], [3, 4, 'Player2', 5]]);
assert.throws(() => mv(g, 'Player2', [3, 4], [4, 4]), /Player1's turn/);
assert.throws(() => mv(g, 'Player1', [3, 4], [4, 4]), /isn't one of your pieces/);
assert.throws(() => mv(g, 'Player1', [6, 5], [5, 5]), /Bombs can't move/);
assert.throws(() => mv(g, 'Player1', [9, 9], [8, 9]), /Flags can't move/);
assert.throws(() => mv(g, 'Player1', [6, 4], [5, 5]), /one square/);
assert.throws(() => mv(g, 'Player1', [6, 4], [4, 4]), /one square/);
assert.throws(() => mv(g, 'Player1', [7, 5], [6, 5]), /one square/, "can't move onto your own piece");
assert.throws(() => mv(g, 'Player1', [6, 4], [6, 4]), /one square/);
assert.throws(() => mv(g, 'Player1', [6, 4], [12, 4]), /Bad move/);
g.board[6][2] = { id: 99, owner: 'Player1', rank: 6, moved: false, known: false };
assert.throws(() => mv(g, 'Player1', [6, 2], [5, 2]), /lakes/);
mv(g, 'Player1', [6, 4], [5, 4]);
assert.strictEqual(g.board[5][4].rank, 7);
assert.strictEqual(g.board[5][4].moved, true);
assert.strictEqual(g.board[5][4].known, false, 'a one-square move reveals nothing');
assert.strictEqual(st.currentPlayer(g), 'Player2');
// Player2's lieutenant attacks Player1's major and loses; the major is now known.
mv(g, 'Player2', [3, 4], [4, 4]);
mv(g, 'Player1', [9, 0], [8, 0]);
mv(g, 'Player2', [4, 4], [5, 4]);
assert.strictEqual(g.board[5][4].rank, 7);
assert.strictEqual(g.board[5][4].owner, 'Player1');
assert.strictEqual(g.board[5][4].known, true);
assert.deepStrictEqual(g.captured.Player2, [5]);
assert.deepStrictEqual(g.last.battle, { attacker: 5, defender: 7, defenderOwner: 'Player1', outcome: 'defender' });
v = st.view(g, 'Player2');
assert.strictEqual(v.board[5][4].rank, 7, 'the winner of a battle is revealed');
assert.strictEqual(st.turnMessage(g), "Player2's Lieutenant (6) lost to your Major (4). Your move in Stratego.");

// Scouts: slide through empty squares, stop at pieces and lakes, attack at the end of the slide.
g = pos([...base, [9, 4, 'Player1', 2], [5, 4, 'Player1', 3], [2, 4, 'Player2', 6], [8, 3, 'Player1', 4]]);
assert.throws(() => mv(g, 'Player1', [9, 4], [4, 4]), /straight line/, 'blocked by its own miner');
assert.throws(() => mv(g, 'Player1', [9, 4], [8, 3]), /straight line/, 'no diagonals');
mv(g, 'Player1', [9, 4], [9, 1]);
assert.strictEqual(g.board[9][1].known, true, 'a long scout move gives the scout away');
mv(g, 'Player2', [0, 9], [1, 9]);
mv(g, 'Player1', [5, 4], [4, 4]);
mv(g, 'Player2', [1, 9], [0, 9]);
{
  const lake = pos([...base, [9, 2, 'Player1', 2]]);
  const t = R.targets(lake.board, 9, 2, 2, 'Player1').map((x) => x.join(','));
  assert(t.includes('6,2') && !t.includes('5,2') && !t.includes('4,2') && !t.includes('3,2'), 'scouts stop at the lake edge');
  assert(t.includes('9,8') && !t.includes('9,9'), 'and at their own pieces');
}
// Scout attacks a distant piece at the end of its slide.
g = pos([...base, [8, 5, 'Player1', 2], [2, 5, 'Player2', 3]]);
assert.throws(() => mv(g, 'Player1', [8, 5], [1, 5]), /straight line/, "can't jump over a piece");
mv(g, 'Player1', [8, 5], [2, 5]);
assert.strictEqual(g.board[2][5].owner, 'Player2', 'the miner beats the scout');
assert.deepStrictEqual(g.captured.Player1, [2]);
assert.strictEqual(g.board[8][5], null);

// Spy, bombs, equal ranks.
g = pos([...base, [6, 0, 'Player1', 1], [5, 0, 'Player2', 10], [6, 8, 'Player1', 9], [5, 8, 'Player2', 'B'], [7, 8, 'Player1', 3], [6, 6, 'Player1', 8], [5, 6, 'Player1', 4]]);
g.board[5][6] = null; g.board[5][5] = { id: 500, owner: 'Player2', rank: 8, moved: false, known: false };
mv(g, 'Player1', [6, 0], [5, 0]);
assert.strictEqual(g.board[5][0].rank, 1, 'spy takes the marshal');
mv(g, 'Player2', [0, 9], [1, 9]);
mv(g, 'Player1', [6, 8], [5, 8]);
assert.strictEqual(g.board[5][8].rank, 'B', 'the general blows up');
assert.strictEqual(g.board[5][8].known, true);
assert.strictEqual(g.board[6][8], null);
mv(g, 'Player2', [1, 9], [0, 9]);
mv(g, 'Player1', [7, 8], [6, 8]);
mv(g, 'Player2', [0, 9], [2, 9]);
mv(g, 'Player1', [6, 8], [5, 8]);
assert.strictEqual(g.board[5][8].rank, 3, 'the miner defuses it');
mv(g, 'Player2', [2, 9], [1, 9]);
mv(g, 'Player1', [6, 6], [6, 5]);
mv(g, 'Player2', [5, 5], [6, 5]);
assert.strictEqual(g.board[6][5], null, 'equal ranks both go');
assert(g.captured.Player1.includes(8) && g.captured.Player2.includes(8));

// Two-square rule.
g = pos([...base, [6, 4, 'Player1', 5], [3, 4, 'Player2', 5]]);
mv(g, 'Player1', [6, 4], [5, 4]); mv(g, 'Player2', [3, 4], [2, 4]);
mv(g, 'Player1', [5, 4], [6, 4]); mv(g, 'Player2', [2, 4], [3, 4]);
mv(g, 'Player1', [6, 4], [5, 4]); mv(g, 'Player2', [3, 4], [2, 4]);
assert.throws(() => mv(g, 'Player1', [5, 4], [6, 4]), /more than three times in a row/);
mv(g, 'Player1', [5, 4], [5, 5]);
mv(g, 'Player2', [2, 4], [2, 5]);
mv(g, 'Player1', [5, 5], [5, 4]);

// Capturing the flag wins.
g = pos([...base, [1, 0, 'Player1', 4]]);
mv(g, 'Player1', [1, 0], [0, 0]);
assert.strictEqual(g.status, 'finished');
assert.deepStrictEqual(g.winners, ['Player1']);
assert.match(g.endReason, /captured the flag/);
assert.throws(() => mv(g, 'Player2', [0, 9], [1, 9]), /over/);
v = st.view(g, 'Player2');
assert(v.board.flat().filter(Boolean).every((c) => c.rank !== null), 'everything is revealed at the end');
assert.deepStrictEqual(st.finalScores(g).scores, { Player1: 1, Player2: 0 });

// No movable pieces left: you lose.
g = pos([[0, 0, 'Player2', 'F'], [9, 9, 'Player1', 'F'], [0, 1, 'Player2', 'B'], [1, 0, 'Player2', 2], [2, 0, 'Player1', 6], [9, 0, 'Player1', 2]]);
mv(g, 'Player1', [2, 0], [1, 0]);
assert.strictEqual(g.status, 'finished');
assert.deepStrictEqual(g.winners, ['Player1']);
assert.match(g.endReason, /no pieces left that can move/);

// Surrender.
g = pos(base);
st.move(g, 'Player2', { type: 'resign' });
assert.deepStrictEqual(g.winners, ['Player1']);

// --- full random games ---
function check(g) {
  let n = 0;
  for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) if (g.board[r][c]) { n++; assert(!R.isLake(r, c), 'piece in a lake'); }
  assert.strictEqual(n + g.captured.Player1.length + g.captured.Player2.length, 80, 'piece count');
}
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
let ended = { flag: 0, stuck: 0, long: 0, draw: 0 };
for (let n = 0; n < 60; n++) {
  g = st.create(['Player1', 'Player2']);
  st.move(g, 'Player1', { type: 'setup', layout: shuffle(army()) });
  st.move(g, 'Player2', { type: 'setup', layout: shuffle(army()) });
  let turns = 0;
  while (g.status === 'active' && turns < 3000) {
    const p = st.currentPlayer(g);
    const moves = st.legalMoves(g, p);
    assert(moves.length > 0, 'the player to move always has a move');
    // Prefer attacks, so games end.
    const attacks = moves.filter((m) => g.board[m.to[0]][m.to[1]]);
    const pool = attacks.length && Math.random() < 0.7 ? attacks : moves;
    let done = false;
    for (const m of shuffle(pool)) { try { st.move(g, p, { type: 'move', ...m }); done = true; break; } catch (e) { assert.match(e.message, /back and forth/); } }
    if (!done) st.move(g, p, { type: 'resign' });
    check(g);
    turns++;
  }
  if (g.status === 'active') ended.long++;
  else if (g.winners.length === 2) ended.draw++;
  else if (/flag/.test(g.endReason)) ended.flag++;
  else ended.stuck++;
}
assert(ended.flag > 0);
console.log(`stratego tests passed: 60 random games (${ended.flag} flag captures, ${ended.stuck} out of moves, ${ended.draw} draws, ${ended.long} still going after 3000 moves)`);
