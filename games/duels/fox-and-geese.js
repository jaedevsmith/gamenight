'use strict';
// Fox and Geese on the cross-shaped board (33 points). 13 geese try to pen the fox in; the fox jumps
// geese to take them. Geese move one step forward or sideways (never back, never diagonally); the fox
// moves one step any way along the lines, or jumps (and can chain jumps). The fox wins if fewer than 9
// geese are left; the geese win when the fox can't move. Geese move first.
const { makeDuel } = require('../duel');
// 7 x 7 grid with the corners cut off. Lines: orthogonal everywhere, diagonals on points where x+y is even.
const N = 7;
const ON = (x, y) => x >= 0 && y >= 0 && x < N && y < N && ((x >= 2 && x <= 4) || (y >= 2 && y <= 4));
const DIRS = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1], ...((x + y) % 2 === 0 ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : [])];
const idx = (x, y) => y * N + x;
function init() { const b = Array(N * N).fill(-1); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (ON(x, y) && (y <= 1 || (y === 2))) b[idx(x, y)] = 0; b[idx(3, 4)] = 1; return { side: 0, board: b }; }
// side 0 = geese (start at top, move down/sideways), side 1 = fox
function foxJumps(b, at, path) {
  const out = []; const x = at % N; const y = Math.floor(at / N);
  for (const [dx, dy] of DIRS(x, y)) { const mx = x + dx; const my = y + dy; const tx = x + 2 * dx; const ty = y + 2 * dy; if (ON(tx, ty) && b[idx(mx, my)] === 0 && b[idx(tx, ty)] === -1) { const nb = b.slice(); nb[idx(mx, my)] = -1; nb[at] = -1; nb[idx(tx, ty)] = 1; const p2 = [...path, idx(tx, ty)]; const more = foxJumps(nb, idx(tx, ty), p2); out.push(...(more.length ? more : [p2])); } }
  return out;
}
function moves(p) {
  const out = [];
  p.board.forEach((v, i) => {
    if (v !== p.side) return;
    const x = i % N; const y = Math.floor(i / N);
    if (p.side === 1) {
      for (const path of foxJumps(p.board, i, [i])) out.push({ path });
      for (const [dx, dy] of DIRS(x, y)) if (ON(x + dx, y + dy) && p.board[idx(x + dx, y + dy)] === -1) out.push({ path: [i, idx(x + dx, y + dy)] });
    } else for (const [dx, dy] of DIRS(x, y)) if (dy >= 0 && !(dx && dy) && ON(x + dx, y + dy) && p.board[idx(x + dx, y + dy)] === -1) out.push({ path: [i, idx(x + dx, y + dy)] });
  });
  return out;
}
module.exports = makeDuel({
  type: 'fox-and-geese', name: 'Fox and Geese', firstWord: 'plays the geese and goes first',
  init, moves,
  play: (p, m) => { const b = p.board.slice(); const v = b[m.path[0]]; b[m.path[0]] = -1; for (let k = 1; k < m.path.length; k++) { const a = m.path[k - 1]; const c = m.path[k]; const ax = a % N; const ay = Math.floor(a / N); const cx = c % N; const cy = Math.floor(c / N); if (Math.abs(cx - ax) === 2 || Math.abs(cy - ay) === 2) b[idx((ax + cx) / 2, (ay + cy) / 2)] = -1; } b[m.path[m.path.length - 1]] = v; return { side: 1 - p.side, board: b, lastPath: m.path, ply: (p.ply || 0) + 1 }; },
  result: (p) => { const geese = p.board.filter((v) => v === 0).length; if (geese < 9) return 1; if (p.side === 1 && !moves(p).length) return 0; if (p.side === 0 && !moves(p).length) return 1; return (p.ply || 0) >= 200 ? 'draw' : null; },
  key: (m) => m.path.join('-'),
  describe: (p, m) => (p.side ? (m.path.length > 2 || Math.abs((m.path[1] % N) - (m.path[0] % N)) === 2 || Math.abs(Math.floor(m.path[1] / N) - Math.floor(m.path[0] / N)) === 2 ? 'the fox jumped' : 'the fox moved') : 'a goose moved'),
  evaluate: (p, side) => { const geese = p.board.filter((v) => v === 0).length; const fox = p.board.indexOf(1); const fx = fox % N; const fy = Math.floor(fox / N); let free = 0; for (const [dx, dy] of DIRS(fx, fy)) if (ON(fx + dx, fy + dy) && p.board[idx(fx + dx, fy + dy)] === -1) free++; let advance = 0; p.board.forEach((v, i) => { if (v === 0) advance += Math.floor(i / N); }); const goose = geese * 20 - free * 6 + advance; return side === 0 ? goose : -goose; },
  depth: { easy: 1, medium: 3, hard: 5 }, budget: { easy: 500, medium: 15000, hard: 120000 },
});
module.exports.ON = ON;
