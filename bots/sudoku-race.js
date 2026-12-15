'use strict';
// Claude for race Sudoku (two or more players): solves the puzzle from the givens, then fills squares in.
// Hard never misses; medium sometimes puts a wrong number in and fixes it later; easy stops partway.
const S = require('../games/sudoku-solver');
const solved = new Map();
function solve(given) {
  const g = given.slice();
  const ok = (i, n) => S.PEERS[i].every((j) => g[j] !== n);
  return (function go() {
    let best = -1; let opts = null;
    for (let i = 0; i < 81; i++) if (!g[i]) { const o = []; for (let n = 1; n <= 9; n++) if (ok(i, n)) o.push(n); if (!opts || o.length < opts.length) { best = i; opts = o; if (!o.length) return null; } }
    if (best < 0) return g.slice();
    for (const n of opts) { g[best] = n; const r = go(); if (r) return r; } g[best] = 0; return null;
  })();
}
function choose(view, me, level) {
  const v = view.mine; if (!v || view.myMoves > 300) return [{ type: 'finish' }];
  const key = v.given.map((x, i) => (x ? v.grid[i] : 0)).join('');
  if (!solved.has(key)) { if (solved.size > 50) solved.clear(); solved.set(key, solve(v.grid.map((d, i) => (v.given[i] ? d : 0)))); }
  const sol = solved.get(key); if (!sol) return [{ type: 'finish' }];
  const todo = []; for (let i = 0; i < 81; i++) if (v.grid[i] !== sol[i]) todo.push(i);
  if (!todo.length) return [{ type: 'finish' }];
  if (level === 'easy' && todo.length < 20) return [{ type: 'finish' }];
  const i = todo[Math.floor(Math.random() * todo.length)];
  if (level !== 'hard' && !v.grid[i] && Math.random() < (level === 'easy' ? 0.15 : 0.08)) return [{ type: 'set', cell: i, n: (sol[i] % 9) + 1 }, { type: 'finish' }];
  return [{ type: 'set', cell: i, n: sol[i] }, { type: 'finish' }];
}
module.exports = { sudoku: { choose } };
