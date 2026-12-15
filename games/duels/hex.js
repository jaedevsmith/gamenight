'use strict';
// Hex on an 11 x 11 rhombus. Red joins top to bottom, blue joins left to right. No draws.
// The swap rule: after red's first stone, blue may take it over instead of playing.
const { makeDuel } = require('../duel');
const N = 11;
const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]];
function connected(b, side) {
  const start = []; for (let k = 0; k < N; k++) start.push(side === 0 ? k : k * N);
  const seen = new Set(); const stack = start.filter((i) => b[i] === side);
  stack.forEach((i) => seen.add(i));
  while (stack.length) { const i = stack.pop(); const x = i % N; const y = Math.floor(i / N); if (side === 0 ? y === N - 1 : x === N - 1) return true; for (const [dx, dy] of NB) { const a = x + dx; const c = y + dy; const j = c * N + a; if (a >= 0 && c >= 0 && a < N && c < N && b[j] === side && !seen.has(j)) { seen.add(j); stack.push(j); } } }
  return false;
}
// Shortest path cost (0 for own stones, 1 for empty) for side across the board: a classic Hex heuristic.
function distance(b, side) {
  const dist = Array(N * N).fill(Infinity); const q = [];
  for (let k = 0; k < N; k++) { const i = side === 0 ? k : k * N; if (b[i] === 1 - side) continue; dist[i] = b[i] === side ? 0 : 1; q.push(i); }
  while (q.length) { q.sort((a, c) => dist[a] - dist[c]); const i = q.shift(); const x = i % N; const y = Math.floor(i / N); for (const [dx, dy] of NB) { const a = x + dx; const c = y + dy; if (a < 0 || c < 0 || a >= N || c >= N) continue; const j = c * N + a; if (b[j] === 1 - side) continue; const d = dist[i] + (b[j] === side ? 0 : 1); if (d < dist[j]) { dist[j] = d; q.push(j); } } }
  let best = Infinity; for (let k = 0; k < N; k++) best = Math.min(best, dist[side === 0 ? (N - 1) * N + k : k * N + N - 1]);
  return best;
}
module.exports = makeDuel({
  type: 'hex', name: 'Hex', firstWord: 'plays red (top to bottom) and goes first',
  init: () => ({ side: 0, board: Array(N * N).fill(-1), stones: 0 }),
  moves: (p) => { const out = p.board.map((v, i) => (v === -1 ? { cell: i } : null)).filter(Boolean); if (p.stones === 1) out.unshift({ swap: true }); return out; },
  play: (p, m) => { const b = p.board.slice(); if (m.swap) { const i = b.indexOf(0); b[i] = -1; const x = i % N; const y = Math.floor(i / N); b[x * N + y] = 1; } else b[m.cell] = p.side; return { side: 1 - p.side, board: b, stones: p.stones + 1, lastCell: m.swap ? null : m.cell }; },
  result: (p) => (connected(p.board, 0) ? 0 : connected(p.board, 1) ? 1 : null),
  describe: (p, m) => (m.swap ? 'swapped' : `${'abcdefghijk'[m.cell % N]}${Math.floor(m.cell / N) + 1}`),
  evaluate: (p, side) => distance(p.board, 1 - side) - distance(p.board, side),
  orderMoves: (p, ms) => { const c = (N - 1) / 2; return ms.filter((m) => !m.swap).map((m) => { const x = m.cell % N; const y = Math.floor(m.cell / N); let near = 0; for (const [dx, dy] of NB) { const a = x + dx; const d = y + dy; if (a >= 0 && d >= 0 && a < N && d < N && p.board[d * N + a] !== -1) near++; } return { m, s: near * 3 - Math.abs(x - c) - Math.abs(y - c) + Math.random() }; }).sort((a, b) => b.s - a.s).slice(0, 14).map((x) => x.m); },
  depth: { easy: 1, medium: 2, hard: 3 }, budget: { easy: 300, medium: 2000, hard: 12000 },
});
