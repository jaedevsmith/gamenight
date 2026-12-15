'use strict';
// Claude for Blokus. Easy places a random piece, biggest first-ish. Medium plays its biggest pieces
// early, toward the middle. Hard also counts the new corners a placement opens for itself and the ones
// it takes away from everyone else.
const B = require('../games/blokus');
function choose(v, me, level) {
  const s = { n: v.n, board: v.board, starts: v.starts, left: v.left, placed: v.placedCount };
  const pl = v.mine; let ps = B.placements(s, pl);
  if (!ps.length) return [];
  const n = v.n; const c = (n - 1) / 2;
  const cornersFor = (board, who) => { let k = 0; for (let i = 0; i < n * n; i++) { if (board[i] !== -1) continue; const x = i % n; const y = (i / n) | 0; let side = false; let diag = false; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx; const yy = y + dy; if (xx >= 0 && yy >= 0 && xx < n && yy < n && board[yy * n + xx] === who) side = true; } if (side) continue; for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const xx = x + dx; const yy = y + dy; if (xx >= 0 && yy >= 0 && xx < n && yy < n && board[yy * n + xx] === who) diag = true; } if (diag) k++; } return k; };
  if (level === 'easy') { ps = ps.sort((a, b) => b.cells.length - a.cells.length + (Math.random() - 0.5) * 4); return ps.slice(0, 30).map((m) => ({ type: 'place', piece: m.piece, o: m.o, x: m.x, y: m.y })); }
  if (ps.length > 1500) ps = ps.filter((m) => m.cells.length >= Math.max(...ps.map((q) => q.cells.length)) - 1);
  const scored = ps.map((m) => {
    let sc = m.cells.length * 10 - m.cells.reduce((a, i) => a + Math.abs((i % n) - c) + Math.abs(((i / n) | 0) - c), 0) / m.cells.length * (level === 'hard' ? 0.6 : 1);
    if (level === 'hard') {
      const b = v.board.slice(); for (const i of m.cells) b[i] = pl;
      sc += cornersFor(b, pl) * 1.5;
      for (let o = 0; o < v.players.length; o++) if (o !== pl && !v.out[o]) sc -= cornersFor(b, o) * 0.8;
    }
    return { m, sc };
  });
  scored.sort((a, b) => b.sc - a.sc);
  return scored.slice(0, 30).map(({ m }) => ({ type: 'place', piece: m.piece, o: m.o, x: m.x, y: m.y }));
}
module.exports = { blokus: { choose } };
