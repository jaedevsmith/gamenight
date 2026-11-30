'use strict';
// Builds games/sudoku-puzzles.json: puzzles with exactly one solution, sorted into Easy/Medium/Hard/Expert by
// the techniques they need (see games/sudoku-solver.js). Run: node tools/sudoku-gen.js [perLevel]
// Each game shuffles a bank puzzle (digits, rows, columns), so a modest bank feels endless.
const fs = require('fs');
const path = require('path');
const S = require('../games/sudoku-solver');

const PER = Number(process.argv[2] || 120);
const want = { Easy: PER, Medium: PER, Hard: PER, Expert: PER };
const bank = { Easy: [], Medium: [], Hard: [], Expert: [] };
const t0 = Date.now();
const full = () => Object.entries(bank).every(([k, v]) => v.length >= want[k]);

// Take away clue pairs (symmetric about the center) while the answer stays unique.
// keep(puzzle) can veto a removal (Easy keeps the puzzle solvable with singles only).
function dig(solution, { stopAt = 17, keep = () => true } = {}) {
  const p = solution.slice();
  const order = [...Array(41).keys()].sort(() => Math.random() - 0.5);
  for (const i of order) {
    const j = 80 - i;
    const clues = p.filter(Boolean).length;
    if (clues - (i === j ? 1 : 2) < stopAt) continue;
    const a = p[i], b = p[j];
    p[i] = 0; p[j] = 0;
    if (S.countSolutions(p, 2) !== 1 || !keep(p)) { p[i] = a; p[j] = b; }
  }
  return p;
}

let tries = 0;
while (!full()) {
  tries++;
  const sol = S.randomSolution();
  if (bank.Easy.length < want.Easy && tries % 4 === 0) {
    const target = 36 + Math.floor(Math.random() * 5); // 36-40 clues
    const p = dig(sol, { stopAt: target, keep: (q) => S.grade(q).level === 1 });
    const n = p.filter(Boolean).length;
    if (n <= 41 && S.grade(p).level === 1) bank.Easy.push([S.toStr(p), S.toStr(sol)]);
    continue;
  }
  const p = dig(sol);
  const { level } = S.grade(p);
  const n = p.filter(Boolean).length;
  const key = { 2: 'Medium', 3: 'Hard', 4: 'Expert' }[level]; // 1 is Easy-grade but too sparse for Easy; 5 is too hard to use
  if (key && bank[key].length < want[key]) bank[key].push([S.toStr(p), S.toStr(sol)]);
  if (tries % 200 === 0) console.error(`${tries} tries, ${Math.round((Date.now() - t0) / 1000)}s:`, Object.fromEntries(Object.entries(bank).map(([k, v]) => [k, v.length])));
}
fs.writeFileSync(path.join(__dirname, '..', 'games', 'sudoku-puzzles.json'), JSON.stringify(bank));
console.log(`done in ${Math.round((Date.now() - t0) / 1000)}s after ${tries} tries:`, Object.fromEntries(Object.entries(bank).map(([k, v]) => [k, `${v.length} (clues ${Math.min(...v.map(([p]) => p.replace(/\./g, '').length))}-${Math.max(...v.map(([p]) => p.replace(/\./g, '').length))})`])));
