'use strict';
// Pentago: a 6 x 6 board in four 3 x 3 quarters. Place a marble, then twist any quarter a quarter turn.
// Five in a row wins (checked after the twist; if both make five it's a draw).
const { makeDuel } = require('../duel');
const N = 6;
const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
function five(b, v) { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (const [dx, dy] of DIRS) { let k = 0; while (k < 5) { const a = x + dx * k; const c = y + dy * k; if (a < 0 || c < 0 || a >= N || c >= N || b[c * N + a] !== v) break; k++; } if (k === 5) return true; } return false; }
function twist(b, q, cw) {
  const ox = (q % 2) * 3; const oy = Math.floor(q / 2) * 3; const nb = b.slice();
  for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) { const [sx, sy] = cw ? [y, 2 - x] : [2 - y, x]; nb[(oy + y) * N + ox + x] = b[(oy + sy) * N + ox + sx]; }
  return nb;
}
module.exports = makeDuel({
  type: 'pentago', name: 'Pentago', firstWord: 'plays white and goes first',
  init: () => ({ side: 0, board: Array(36).fill(-1) }),
  moves: (p) => { const out = []; p.board.forEach((v, i) => { if (v === -1) for (let q = 0; q < 4; q++) for (const cw of [true, false]) out.push({ cell: i, q, cw }); }); return out; },
  play: (p, m) => { let b = p.board.slice(); b[m.cell] = p.side; b = twist(b, m.q, m.cw); return { side: 1 - p.side, board: b, lastCell: m.cell, lastQ: m.q }; },
  result: (p) => { const a = five(p.board, 0); const c = five(p.board, 1); if (a && c) return 'draw'; if (a) return 0; if (c) return 1; return p.board.every((v) => v !== -1) ? 'draw' : null; },
  describe: (p, m) => `${'abcdef'[m.cell % N]}${Math.floor(m.cell / N) + 1}, turned the ${['top left', 'top right', 'bottom left', 'bottom right'][m.q]} quarter ${m.cw ? 'clockwise' : 'counter-clockwise'}`,
  evaluate: (p, side) => { let s = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (const [dx, dy] of DIRS) { let me = 0; let them = 0; let ok = true; for (let k = 0; k < 5; k++) { const a = x + dx * k; const c = y + dy * k; if (a < 0 || c < 0 || a >= N || c >= N) { ok = false; break; } const v = p.board[c * N + a]; if (v === side) me++; else if (v === 1 - side) them++; } if (!ok) continue; if (!them) s += [0, 1, 4, 16, 64][me] || 0; if (!me) s -= [0, 1, 4, 18, 80][them] || 0; } return s; },
  orderMoves: (p, ms) => { const b = p.board; const near = (i) => { const x = i % N; const y = Math.floor(i / N); let n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const a = x + dx; const c = y + dy; if (a >= 0 && c >= 0 && a < N && c < N && b[c * N + a] !== -1) n++; } return n; }; return ms.map((m) => ({ m, s: near(m.cell) + Math.random() })).sort((a, c) => c.s - a.s).map((x) => x.m); },
  depth: { easy: 1, medium: 1, hard: 2 }, budget: { easy: 400, medium: 400, hard: 30000 },
});
