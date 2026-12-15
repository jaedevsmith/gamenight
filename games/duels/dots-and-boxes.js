'use strict';
// Dots and Boxes: take turns drawing a line between two neighboring dots. Close a box and it's yours,
// and you draw again. Most boxes wins.
const { makeDuel } = require('../duel');
const SIZES = ['3 x 3', '4 x 4', '5 x 5'];
// Lines: horizontal h[y][x] (y 0..n, x 0..n-1) and vertical v[y][x] (y 0..n-1, x 0..n). Stored flat.
const dims = (n) => ({ hCount: (n + 1) * n, vCount: n * (n + 1) });
function boxesTouched(n, line) {
  const out = [];
  if (line < (n + 1) * n) { const y = Math.floor(line / n); const x = line % n; if (y > 0) out.push((y - 1) * n + x); if (y < n) out.push(y * n + x); }
  else { const k = line - (n + 1) * n; const y = Math.floor(k / (n + 1)); const x = k % (n + 1); if (x > 0) out.push(y * n + x - 1); if (x < n) out.push(y * n + x); }
  return out;
}
function sidesOf(n, box) { const y = Math.floor(box / n); const x = box % n; const H = (n + 1) * n; return [y * n + x, (y + 1) * n + x, H + y * (n + 1) + x, H + y * (n + 1) + x + 1]; }
module.exports = makeDuel({
  type: 'dots-and-boxes', name: 'Dots and Boxes', firstWord: 'goes first',
  options: [{ id: 'size', label: 'Boxes', choices: SIZES, default: SIZES[1] }],
  init: (r) => { const n = Number(String(r.size || SIZES[1])[0]); const d = dims(n); return { side: 0, n, lines: Array(d.hCount + d.vCount).fill(-1), boxes: Array(n * n).fill(-1) }; },
  moves: (p) => p.lines.map((v, i) => (v === -1 ? { line: i } : null)).filter(Boolean),
  play: (p, m) => {
    const lines = p.lines.slice(); lines[m.line] = p.side;
    const boxes = p.boxes.slice(); let closed = 0;
    for (const b of boxesTouched(p.n, m.line)) if (sidesOf(p.n, b).every((l) => lines[l] !== -1)) { boxes[b] = p.side; closed++; }
    return { side: closed ? p.side : 1 - p.side, n: p.n, lines, boxes, lastLine: m.line };
  },
  result: (p) => { if (p.boxes.some((b) => b === -1)) return null; const a = p.boxes.filter((b) => b === 0).length; const c = p.boxes.length - a; return a > c ? 0 : c > a ? 1 : 'draw'; },
  describe: () => '',
  evaluate: (p, side) => { let s = (p.boxes.filter((b) => b === side).length - p.boxes.filter((b) => b === 1 - side).length) * 10; for (let b = 0; b < p.boxes.length; b++) if (p.boxes[b] === -1 && sidesOf(p.n, b).filter((l) => p.lines[l] !== -1).length === 3) s += 4; return s; },
  orderMoves: (p, ms) => { const score = (m) => { let s = 0; for (const b of boxesTouched(p.n, m.line)) { const k = sidesOf(p.n, b).filter((l) => p.lines[l] !== -1).length; s += k === 3 ? 10 : k === 2 ? -5 : 0; } return s; }; return ms.map((m) => ({ m, s: score(m) + Math.random() })).sort((a, b) => b.s - a.s).map((x) => x.m); },
  winText: (p, r) => `${p.boxes.filter((b) => b === r).length} boxes to ${p.boxes.filter((b) => b === 1 - r).length}`,
  depth: { easy: 1, medium: 3, hard: 6 }, budget: { easy: 500, medium: 10000, hard: 120000 },
});
