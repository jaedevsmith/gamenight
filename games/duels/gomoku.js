'use strict';
// Gomoku: five in a row on a 15 x 15 board. Black goes first.
const { makeDuel } = require('../duel');
const N = 15;
const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
function runAt(b, i, v) { const x0 = i % N; const y0 = Math.floor(i / N); let best = 0; for (const [dx, dy] of DIRS) { let n = 1; for (const s of [1, -1]) { let x = x0 + dx * s; let y = y0 + dy * s; while (x >= 0 && y >= 0 && x < N && y < N && b[y * N + x] === v) { n++; x += dx * s; y += dy * s; } } best = Math.max(best, n); } return best; }
function near(b) { const out = new Set(); b.forEach((v, i) => { if (v === -1) return; const x = i % N; const y = Math.floor(i / N); for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const a = x + dx; const c = y + dy; if (a >= 0 && c >= 0 && a < N && c < N && b[c * N + a] === -1) out.add(c * N + a); } }); return out.size ? [...out] : [Math.floor(N * N / 2)]; }
function cellScore(b, i, side) { let s = 0; for (const v of [side, 1 - side]) { b[i] = v; const r = runAt(b, i, v); s += (v === side ? 1.1 : 1) * [0, 1, 4, 20, 120, 2000][Math.min(r, 5)]; } b[i] = -1; return s; }
module.exports = makeDuel({
  type: 'gomoku', name: 'Gomoku', firstWord: 'plays black and goes first',
  init: () => ({ side: 0, board: Array(N * N).fill(-1), won: null }),
  moves: (p) => near(p.board).map((cell) => ({ cell })),
  // Anywhere open is legal; Claude only looks near the stones (moves()), people can tap any empty point.
  play: (p, m) => { const b = p.board.slice(); b[m.cell] = p.side; return { side: 1 - p.side, board: b, won: runAt(b, m.cell, p.side) >= 5 ? p.side : null, lastCell: m.cell }; },
  result: (p) => (p.won !== null && p.won !== undefined ? p.won : p.board.every((v) => v !== -1) ? 'draw' : null),
  orderMoves: (p, ms) => { const b = p.board.slice(); return ms.map((m) => ({ m, s: cellScore(b, m.cell, p.side) })).sort((a, c) => c.s - a.s).slice(0, 12).map((x) => x.m); },
  describe: (p, m) => `${'ABCDEFGHJKLMNOP'[m.cell % N]}${N - Math.floor(m.cell / N)}`,
  evaluate: (p, side) => { let s = 0; const b = p.board.slice(); for (const i of near(b)) { b[i] = side; s += [0, 1, 3, 12, 60, 5000][Math.min(runAt(b, i, side), 5)]; b[i] = 1 - side; s -= [0, 1, 3, 14, 80, 6000][Math.min(runAt(b, i, 1 - side), 5)]; b[i] = -1; } return s / 10; },
  legalAll: (p) => p.board.map((v, i) => (v === -1 ? { cell: i } : null)).filter(Boolean),
  depth: { easy: 1, medium: 2, hard: 3 }, budget: { easy: 500, medium: 3000, hard: 15000 },
});
