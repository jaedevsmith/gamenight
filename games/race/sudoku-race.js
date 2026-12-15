'use strict';
// Sudoku as a race: everyone gets the same puzzle from the graded bank. A square is right when it
// matches the (unique) solution; the puzzle is done when every square is right. Fewest moves wins a tie.
const { makeRace } = require('./core');
const S = require('../sudoku-solver');
const BANK = require('../sudoku-puzzles.json');
const LEVELS = ['Easy', 'Medium', 'Hard', 'Expert'];
const spec = {
  type: 'sudoku', name: 'Sudoku', noun: 'puzzle', giveUpWord: 'stopped',
  options: [{ id: 'level', label: 'Difficulty', choices: LEVELS, default: 'Medium' }],
  init(rand, r) { const bank = BANK[r.level] || BANK.Medium; const [p, s] = bank[Math.floor(rand() * bank.length)]; const { puzzle, solution } = S.shuffle(S.fromStr(p), S.fromStr(s), rand); return { puzzle, solution, grid: puzzle.slice(), notes: Array(81).fill(0), wrongs: 0 }; },
  move(b, a) {
    const i = Number(a.cell); if (!(i >= 0 && i < 81)) throw new Error('Pick a square.'); if (b.puzzle[i]) throw new Error('That one is given.');
    if (a.type === 'clear') { b.grid[i] = 0; return; }
    const n = Number(a.n); if (!(n >= 1 && n <= 9)) throw new Error('Pick 1 to 9.');
    if (a.type === 'note') { b.notes[i] ^= 1 << n; return; }
    if (a.type !== 'set') throw new Error('Set, note or clear.');
    b.grid[i] = n; b.notes[i] = 0; for (const j of S.PEERS[i]) b.notes[j] &= ~(1 << n);
    if (n !== b.solution[i]) b.wrongs++;
  },
  right: (b) => b.grid.filter((d, i) => !b.puzzle[i] && d === b.solution[i]).length,
  done: (b) => b.grid.every((d, i) => d === b.solution[i]),
  score: (b) => spec.right(b),
  scoreText: (b) => (spec.done(b) ? 'solved it' : `${spec.right(b)} of ${b.puzzle.filter((d) => !d).length} squares right`),
  progress: (b) => `${b.grid.filter(Boolean).length}/81`,
  // Wrong numbers aren't marked during the race (that would give the answer away); they show at the end.
  view: (b, r, over) => ({ race: true, level: r.level, grid: b.grid, given: b.puzzle.map(Boolean), notes: b.notes, solution: over ? b.solution : null, wrong: over ? b.grid.map((d, i) => !!d && d !== b.solution[i]) : null }),
};
module.exports = makeRace(spec);
