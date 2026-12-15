'use strict';
// Othello: place a disc so it traps a straight line of the other color between it and one of yours;
// everything trapped flips. No move? Pass. Most discs when nobody can move wins.
const { makeDuel } = require('../duel');
const N = 8;
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function flips(b, i, side) {
  const out = [];
  if (b[i] !== -1) return out;
  const x0 = i % N; const y0 = Math.floor(i / N);
  for (const [dx, dy] of D8) { const run = []; let x = x0 + dx; let y = y0 + dy; while (x >= 0 && y >= 0 && x < N && y < N && b[y * N + x] === 1 - side) { run.push(y * N + x); x += dx; y += dy; } if (run.length && x >= 0 && y >= 0 && x < N && y < N && b[y * N + x] === side) out.push(...run); }
  return out;
}
const placements = (b, side) => b.map((v, i) => (v === -1 && flips(b, i, side).length ? i : -1)).filter((i) => i >= 0);
const W = [100, -20, 10, 5, 5, 10, -20, 100, -20, -50, -2, -2, -2, -2, -50, -20, 10, -2, 1, 1, 1, 1, -2, 10, 5, -2, 1, 0, 0, 1, -2, 5, 5, -2, 1, 0, 0, 1, -2, 5, 10, -2, 1, 1, 1, 1, -2, 10, -20, -50, -2, -2, -2, -2, -50, -20, 100, -20, 10, 5, 5, 10, -20, 100];
module.exports = makeDuel({
  type: 'othello', name: 'Othello', firstWord: 'plays black and goes first',
  init: () => { const b = Array(64).fill(-1); b[27] = 1; b[36] = 1; b[28] = 0; b[35] = 0; return { side: 0, board: b }; },
  moves: (p) => { const ps = placements(p.board, p.side); return ps.length ? ps.map((cell) => ({ cell })) : (placements(p.board, 1 - p.side).length ? [{ pass: true }] : []); },
  play: (p, m) => { const b = p.board.slice(); if (!m.pass) { for (const f of flips(b, m.cell, p.side)) b[f] = p.side; b[m.cell] = p.side; } return { side: 1 - p.side, board: b, lastCell: m.pass ? null : m.cell }; },
  result: (p) => { if (placements(p.board, 0).length || placements(p.board, 1).length) return null; const a = p.board.filter((v) => v === 0).length; const c = p.board.filter((v) => v === 1).length; return a > c ? 0 : c > a ? 1 : 'draw'; },
  describe: (p, m) => (m.pass ? 'passed' : `${'abcdefgh'[m.cell % N]}${Math.floor(m.cell / N) + 1}`),
  evaluate: (p, side) => { let s = 0; p.board.forEach((v, i) => { if (v === side) s += W[i]; else if (v === 1 - side) s -= W[i]; }); s += 4 * (placements(p.board, side).length - placements(p.board, 1 - side).length); return s; },
  winText: (p, r) => `${p.board.filter((v) => v === r).length} to ${p.board.filter((v) => v === 1 - r).length}`,
  depth: { easy: 1, medium: 3, hard: 5 }, budget: { easy: 1000, medium: 15000, hard: 150000 },
});
