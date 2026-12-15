'use strict';
// Sudoku: the puzzle bank (unique answers, graded right), shuffles that keep the grade, the three
// mistake settings, notes that clear themselves, undo, hints, the clock, and the solo best-times store.
const test = require('node:test');
const assert = require('assert');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const E = require('../games/sudoku');
const S = require('../games/sudoku-solver');
const BANK = require('../games/sudoku-puzzles.json');

const empties = (s) => s.grid.map((d, i) => (d ? -1 : i)).filter((i) => i >= 0);
const wrongFor = (s, i) => (s.solution[i] % 9) + 1;

test('the bank: every puzzle has one answer, matches its solution, and is graded at its level', () => {
  const want = { Easy: 1, Medium: 2, Hard: 3, Expert: 4 };
  for (const [level, list] of Object.entries(BANK)) {
    assert.ok(list.length >= 100, `${level} has plenty`);
    for (const [p, sol] of list) {
      const out = [];
      assert.strictEqual(S.countSolutions(S.fromStr(p), 2, out), 1, `${level} unique`);
      assert.strictEqual(S.toStr(out), sol);
    }
    for (const [p] of list.slice(0, 25)) assert.strictEqual(S.grade(S.fromStr(p)).level, want[level], `${level} grade`);
  }
});

test('the grader never draws a wrong conclusion', () => {
  for (let t = 0; t < 60; t++) {
    const sol = S.randomSolution();
    const p = sol.slice();
    for (const i of [...Array(81).keys()].sort(() => Math.random() - 0.5)) { const a = p[i]; p[i] = 0; if (S.countSolutions(p, 2) !== 1) p[i] = a; }
    const r = S.grade(p);
    for (let i = 0; i < 81; i++) {
      if (r.grid[i]) assert.strictEqual(r.grid[i], sol[i]);
      else assert.ok(r.cand[i] & (1 << sol[i]), 'the right digit is never ruled out');
    }
  }
});

test('a shuffled puzzle is still valid, unique and the same difficulty', () => {
  for (const level of E.LEVELS) {
    const s = E.create(['Player1'], { rules: { level } });
    assert.strictEqual(S.countSolutions(s.puzzle, 2), 1);
    assert.ok(S.valid(s.solution) && s.solution.every(Boolean));
    assert.ok(s.puzzle.every((d, i) => !d || d === s.solution[i]));
    assert.strictEqual(S.grade(s.puzzle).level, { Easy: 1, Medium: 2, Hard: 3, Expert: 4 }[level]);
  }
});

test('"Show right away": wrong numbers are flagged and counted, no limit', () => {
  const s = E.create(['Player1'], { rules: { level: 'Easy', mistakes: 'Show right away' } });
  const [a, b, c, d] = empties(s);
  for (const i of [a, b, c, d]) E.move(s, 'Player1', { type: 'set', cell: i, n: wrongFor(s, i) });
  const v = E.view(s);
  assert.ok(v.wrong[a] && v.wrong[d]);
  assert.strictEqual(v.mistakes, 4);
  assert.strictEqual(s.status, 'active');
  assert.strictEqual(v.solution, null, 'no peeking at the answer');
});

test('"3 strikes": the third wrong number ends it', () => {
  const s = E.create(['Player1'], { rules: { level: 'Medium', mistakes: '3 strikes' } });
  const [a, b, c] = empties(s);
  E.move(s, 'Player1', { type: 'set', cell: a, n: wrongFor(s, a) });
  E.move(s, 'Player1', { type: 'set', cell: b, n: wrongFor(s, b) });
  assert.strictEqual(E.view(s).strikes, 3);
  E.move(s, 'Player1', { type: 'set', cell: c, n: wrongFor(s, c) });
  assert.strictEqual(s.status, 'finished');
  assert.ok(E.view(s).lost);
  assert.deepStrictEqual(s.winners, []);
  assert.strictEqual(E.soloResult(s).solved, false);
  assert.ok(E.view(s).solution, 'the answer shows at the end');
});

test('"Check when full": nothing is flagged until the grid is full, and then not where', () => {
  const s = E.create(['Player1'], { rules: { level: 'Easy', mistakes: 'Check when full' } });
  const open = empties(s);
  E.move(s, 'Player1', { type: 'set', cell: open[0], n: wrongFor(s, open[0]) });
  assert.strictEqual(E.view(s).wrong, null);
  for (const i of open.slice(1)) E.move(s, 'Player1', { type: 'set', cell: i, n: s.solution[i] });
  assert.strictEqual(s.status, 'active');
  assert.ok(E.view(s).fullWrong);
  assert.strictEqual(E.view(s).wrong, null);
  E.move(s, 'Player1', { type: 'set', cell: open[0], n: s.solution[open[0]] });
  assert.strictEqual(s.status, 'finished');
});

test('notes clear themselves; undo brings back the number and the notes', () => {
  const s = E.create(['Player1'], { rules: { level: 'Hard' } });
  const open = empties(s);
  const i = open[0];
  const peer = S.PEERS[i].find((j) => !s.grid[j]);
  const n = s.solution[i];
  E.move(s, 'Player1', { type: 'note', cell: peer, n });
  E.move(s, 'Player1', { type: 'note', cell: peer, n: n === 9 ? 8 : 9 });
  E.move(s, 'Player1', { type: 'note', cell: i, n: 1 });
  E.move(s, 'Player1', { type: 'set', cell: i, n });
  assert.strictEqual(s.notes[peer] & (1 << n), 0, 'the peer lost that mark');
  assert.ok(s.notes[peer], 'other marks stay');
  assert.strictEqual(s.notes[i], 0);
  E.move(s, 'Player1', { type: 'undo' });
  assert.strictEqual(s.grid[i], 0);
  assert.ok(s.notes[peer] & (1 << n), 'undo put the mark back');
  assert.ok(s.notes[i] & 2);
  assert.throws(() => E.move(s, 'Player1', { type: 'set', cell: s.grid.findIndex(Boolean), n: 1 }), /filled in for you/);
  assert.throws(() => E.move(s, 'Player1', { type: 'note', cell: i, n: 0 }), /1 to 9/);
});

test('hints fill a square for good; counts and the clock', () => {
  const s = E.create(['Player1'], { rules: { level: 'Expert' } });
  const i = empties(s)[3];
  E.move(s, 'Player1', { type: 'set', cell: i, n: wrongFor(s, i), t: 40 });
  E.move(s, 'Player1', { type: 'hint', cell: i, t: 55 });
  assert.strictEqual(s.grid[i], s.solution[i]);
  assert.throws(() => E.move(s, 'Player1', { type: 'clear', cell: i }), /can't be cleared/);
  while (s.undo.length) E.move(s, 'Player1', { type: 'undo' });
  assert.strictEqual(s.grid[i], s.solution[i], 'undo never takes back a hint');
  E.move(s, 'Player1', { type: 'hint' });
  assert.strictEqual(s.hints, 2);
  assert.strictEqual(s.time, 55);
  E.move(s, 'Player1', { type: 'time', t: 30 });
  assert.strictEqual(s.time, 55, 'the clock never runs backwards');
  const v = E.view(s);
  assert.strictEqual(v.counts.reduce((a, b) => a + b, 0), s.grid.filter(Boolean).length);
});

test('over HTTP: settings reach the game, a solved puzzle lands in the best times, not the head-to-head record', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gn-sudoku-'));
  const PORT = String(19100 + Math.floor(Math.random() * 300));
  const env = { ...process.env, PORT, DATA_DIR: dir, PLAYERS: 'Player1,Player2' };
  for (const k of ['HTTP_PROXY', 'HTTPS_PROXY', 'http_proxy', 'https_proxy']) delete env[k];
  const srv = await new Promise((resolve) => { const p = spawn('node', [path.join(__dirname, '..', 'server.js')], { env }); p.stdout.on('data', () => resolve(p)); p.stderr.pipe(process.stderr); });
  const call = async (method, url, body) => { const r = await fetch(`http://127.0.0.1:${PORT}${url}`, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  try {
    const cfg = (await call('GET', '/api/config')).body.games.find((g) => g.type === 'sudoku');
    assert.strictEqual(cfg.min, 1);
    assert.deepStrictEqual(cfg.options.map((o) => o.choices), [E.LEVELS, E.MODES]);
    const { id } = (await call('POST', '/api/games', { type: 'sudoku', player: 'Player1', rules: { level: 'Hard', mistakes: '3 strikes' } })).body;
    let g = (await call('GET', `/api/games/${id}?player=Player1`)).body;
    assert.strictEqual(g.view.level, 'Hard');
    assert.strictEqual(g.view.mode, '3 strikes');
    // Solve it with hints (the server knows the answer), then check the stores.
    for (let k = 0; k < 81 && g.view.status === 'active'; k++) g = (await call('POST', `/api/games/${id}/move`, { player: 'Player1', action: { type: 'hint', t: 100 + k } })).body;
    assert.strictEqual(g.view.status, 'finished');
    const solo = (await call('GET', '/api/solo?player=Player1&type=sudoku')).body.results;
    assert.strictEqual(solo.length, 1);
    assert.strictEqual(solo[0].level, 'Hard');
    assert.strictEqual(solo[0].solved, true);
    assert.ok(solo[0].time >= 100);
    assert.strictEqual((await call('GET', '/api/solo?player=Player2&type=sudoku')).body.results.length, 0);
    const rec = (await call('GET', '/api/records?player=Player1')).body;
    assert.strictEqual(JSON.stringify(rec).includes(id), false, 'solo games stay off the record');
    // Someone else can't play your puzzle.
    const { id: id2 } = (await call('POST', '/api/games', { type: 'sudoku', player: 'Player1', rules: {} })).body;
    assert.ok([400, 403].includes((await call('POST', `/api/games/${id2}/move`, { player: 'Player2', action: { type: 'hint' } })).status));
    g = (await call('GET', `/api/games/${id2}?player=Player1`)).body;
    assert.strictEqual(g.view.level, 'Medium');
    assert.strictEqual(g.view.mode, 'Show right away');
  } finally { srv.kill(); }
});
