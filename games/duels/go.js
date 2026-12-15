'use strict';
// Go. Black plays first. Place a stone on an empty point; groups with no liberties are captured. You
// can't fill your own group's last liberty (suicide) or retake a single stone straight back (ko). Pass
// when you're done; two passes in a row end the game. Area scoring: your stones plus empty points
// surrounded only by your stones, and White gets 6.5 for going second. There's no dead-stone marking, so
// capture stones you think are dead before you pass.
const { makeDuel } = require('../duel');
const SIZES = ['9', '13', '19'];
function nbrs(n, i) { const x = i % n; const y = (i / n) | 0; const out = []; if (x > 0) out.push(i - 1); if (x < n - 1) out.push(i + 1); if (y > 0) out.push(i - n); if (y < n - 1) out.push(i + n); return out; }
function group(b, n, i) {
  const c = b[i]; const stones = [i]; const seen = new Set([i]); const libs = new Set();
  for (let k = 0; k < stones.length; k++) for (const j of nbrs(n, stones[k])) { if (b[j] === -1) libs.add(j); else if (b[j] === c && !seen.has(j)) { seen.add(j); stones.push(j); } }
  return { stones, libs };
}
function place(p, i) {
  const n = p.n; const b = p.board.slice(); const me = p.side; b[i] = me; let caps = 0; const capped = [];
  for (const j of nbrs(n, i)) if (b[j] === 1 - me) { const g = group(b, n, j); if (!g.libs.size) { for (const s of g.stones) { b[s] = -1; capped.push(s); } caps += g.stones.length; } }
  const own = group(b, n, i);
  if (!own.libs.size) return null; // suicide
  const ko = caps === 1 && own.stones.length === 1 && own.libs.size === 1 ? capped[0] : null;
  return { b, caps, ko };
}
function legalAll(p) {
  const out = [{ pass: true }];
  for (let i = 0; i < p.board.length; i++) if (p.board[i] === -1 && i !== p.ko && place(p, i)) out.push({ cell: i });
  return out;
}
// Empty regions and who borders them.
function regions(b, n) {
  const seen = new Uint8Array(b.length); const out = [];
  for (let i = 0; i < b.length; i++) if (b[i] === -1 && !seen[i]) {
    const pts = [i]; seen[i] = 1; const border = new Set();
    for (let k = 0; k < pts.length; k++) for (const j of nbrs(n, pts[k])) { if (b[j] === -1) { if (!seen[j]) { seen[j] = 1; pts.push(j); } } else border.add(b[j]); }
    out.push({ pts, owner: border.size === 1 ? [...border][0] : -1 });
  }
  return out;
}
function area(p) {
  const s = [0, 0]; for (const c of p.board) if (c >= 0) s[c]++;
  for (const r of regions(p.board, p.n)) if (r.owner >= 0) s[r.owner] += r.pts.length;
  return s;
}
// Rough territory estimate for Claude: each empty point goes to the nearer color within 3 steps.
function influence(p) {
  const n = p.n; const dist = [new Int16Array(n * n).fill(99), new Int16Array(n * n).fill(99)];
  for (const c of [0, 1]) { const q = []; p.board.forEach((x, i) => { if (x === c) { dist[c][i] = 0; q.push(i); } }); for (let k = 0; k < q.length; k++) { const i = q[k]; if (dist[c][i] >= 3) continue; for (const j of nbrs(n, i)) if (p.board[j] === -1 && dist[c][j] > dist[c][i] + 1) { dist[c][j] = dist[c][i] + 1; q.push(j); } } }
  const s = [0, 0];
  for (let i = 0; i < n * n; i++) { const c = p.board[i]; if (c >= 0) s[c] += 1; else if (dist[0][i] < dist[1][i]) s[0] += 1; else if (dist[1][i] < dist[0][i]) s[1] += 1; }
  return s;
}
module.exports = makeDuel({
  type: 'go', name: 'Go', firstWord: 'plays Black and goes first',
  options: [{ id: 'size', label: 'Board', choices: SIZES, default: '9' }],
  init: (r) => { const n = Number(r.size || 9); return { side: 0, n, board: Array(n * n).fill(-1), ko: null, passes: 0, caps: [0, 0], lastCell: null, moves: 0 }; },
  legalAll,
  moves: (p) => {
    // Claude doesn't fill its own territory or eyes, and on big boards stays near the action.
    const n = p.n; const own = new Set();
    for (const r of regions(p.board, n)) if (r.owner === p.side && r.pts.length <= Math.max(6, n)) for (const i of r.pts) own.add(i);
    const near = (i) => { if (n === 9 || p.moves < 2) return true; const x = i % n; const y = (i / n) | 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx; const yy = y + dy; if (xx >= 0 && yy >= 0 && xx < n && yy < n && p.board[yy * n + xx] >= 0) return true; } return false; };
    const out = legalAll(p).filter((m) => m.pass || (!own.has(m.cell) && near(m.cell)));
    if (p.moves < 2 && n > 9) { const c = (n * n) >> 1; return [{ cell: c - n * 3 - 3 }, { cell: c - n * 3 + 3 }, { cell: c + n * 3 - 3 }, { cell: c + n * 3 + 3 }, ...out.slice(0, 40)].filter((m) => m.pass || (p.board[m.cell] === -1)); }
    return out;
  },
  orderMoves: (p, ms) => {
    const score = (m) => { if (m.pass) return -5; let s = 0; for (const j of nbrs(p.n, m.cell)) { if (p.board[j] === 1 - p.side) { const g = group(p.board, p.n, j); if (g.libs.size === 1) s += 20 + g.stones.length; else if (g.libs.size === 2) s += 3; } else if (p.board[j] === p.side) { const g = group(p.board, p.n, j); if (g.libs.size === 1) s += 15; } } return s; };
    return ms.map((m) => [score(m), m]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
  },
  play: (p, m) => {
    if (m.pass) return { ...p, side: 1 - p.side, ko: null, passes: p.passes + 1, lastCell: null, moves: p.moves + 1 };
    const r = place(p, m.cell); const caps = p.caps.slice(); caps[p.side] += r.caps;
    return { side: 1 - p.side, n: p.n, board: r.b, ko: r.ko, passes: 0, caps, lastCell: m.cell, moves: p.moves + 1 };
  },
  result: (p) => {
    if (p.passes < 2 && p.moves < p.n * p.n * 3) return null;
    const s = area(p); const w = s[1] + 6.5; return s[0] > w ? 0 : 1;
  },
  key: (m) => (m.pass ? 'pass' : String(m.cell)),
  describe: (p, m) => { if (m.pass) return 'passed'; const x = m.cell % p.n; const y = (m.cell / p.n) | 0; return `${'ABCDEFGHJKLMNOPQRST'[x]}${p.n - y}`; },
  evaluate: (p, side) => { const s = influence(p); const k = [0, 6.5]; return (s[side] + k[side]) - (s[1 - side] + k[1 - side]) + (p.caps[side] - p.caps[1 - side]) * 0.5; },
  viewExtra: (p) => ({ area: area(p) }),
  winText: (p, r) => { const s = area(p); return `${s[r] + (r ? 6.5 : 0)} to ${s[1 - r] + (r ? 0 : 6.5)}`; },
  depth: { easy: 1, medium: 1, hard: 2 }, budget: { easy: 400, medium: 2000, hard: 6000 }, easyRandom: 0.4,
});
