'use strict';
// Checkers (American rules): 8 x 8, dark squares only. Men move one step diagonally forward; kings both
// ways. Jumps are compulsory, and a jumping piece must keep jumping while it can. Reach the far row and
// you're crowned (the move ends there). No pieces or no moves left loses. 40 moves with no capture or
// man move is a draw.
const { makeDuel } = require('../duel');
const N = 8;
// board[i]: -1 empty; 0/1 man of side; 2/3 king of side (side = v % 2).
const sideOf = (v) => (v === -1 ? -1 : v % 2);
const isKing = (v) => v >= 2;
const dirsFor = (v) => (isKing(v) ? [[1, 1], [-1, 1], [1, -1], [-1, -1]] : sideOf(v) === 0 ? [[1, -1], [-1, -1]] : [[1, 1], [-1, 1]]); // side 0 (red) moves up
function jumpsFrom(b, i, v) {
  const out = [];
  const x = i % N; const y = Math.floor(i / N);
  for (const [dx, dy] of dirsFor(v)) {
    const mx = x + dx; const my = y + dy; const tx = x + 2 * dx; const ty = y + 2 * dy;
    if (tx < 0 || ty < 0 || tx >= N || ty >= N) continue;
    const mid = my * N + mx;
    if (sideOf(b[mid]) === 1 - sideOf(v) && b[ty * N + tx] === -1) out.push({ to: ty * N + tx, over: mid });
  }
  return out;
}
// Full jump chains from i: [{ path: [i, a, b...], caps: [...] }].
function chains(b, i, v) {
  const out = [];
  const rec = (bb, at, vv, path, caps) => {
    const js = jumpsFrom(bb, at, vv);
    let any = false;
    for (const j of js) {
      any = true;
      const nb = bb.slice(); nb[at] = -1; nb[j.over] = -1;
      const ty = Math.floor(j.to / N);
      const crowned = !isKing(vv) && (ty === 0 || ty === N - 1);
      const nv = crowned ? vv + 2 : vv;
      nb[j.to] = nv;
      if (crowned) out.push({ path: [...path, j.to], caps: [...caps, j.over] });
      else rec(nb, j.to, nv, [...path, j.to], [...caps, j.over]);
    }
    if (!any && caps.length) out.push({ path, caps });
  };
  rec(b, i, v, [i], []);
  return out;
}
function allMoves(p) {
  const jumps = [];
  const steps = [];
  p.board.forEach((v, i) => {
    if (sideOf(v) !== p.side) return;
    for (const c of chains(p.board, i, v)) jumps.push({ path: c.path });
    const x = i % N; const y = Math.floor(i / N);
    for (const [dx, dy] of dirsFor(v)) { const a = x + dx; const c = y + dy; if (a >= 0 && c >= 0 && a < N && c < N && p.board[c * N + a] === -1) steps.push({ path: [i, c * N + a] }); }
  });
  return jumps.length ? jumps : steps;
}
function init() { const b = Array(64).fill(-1); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if ((x + y) % 2 === 1) { if (y < 3) b[y * N + x] = 1; else if (y > 4) b[y * N + x] = 0; } return { side: 0, board: b, quiet: 0 }; }
module.exports = makeDuel({
  type: 'checkers', name: 'Checkers', firstWord: 'plays red and goes first',
  init,
  moves: allMoves,
  play: (p, m) => {
    const b = p.board.slice();
    const from = m.path[0]; const to = m.path[m.path.length - 1];
    let v = b[from];
    b[from] = -1;
    let captured = false;
    for (let k = 1; k < m.path.length; k++) {
      const a = m.path[k - 1]; const c = m.path[k];
      if (Math.abs((c % N) - (a % N)) === 2) { b[(a + c) / 2] = -1; captured = true; }
    }
    const ty = Math.floor(to / N);
    const man = !isKing(v);
    if (man && ((v === 0 && ty === 0) || (v === 1 && ty === N - 1))) v += 2;
    b[to] = v;
    return { side: 1 - p.side, board: b, quiet: captured || man ? 0 : p.quiet + 1, lastPath: m.path };
  },
  result: (p) => { if (!allMoves(p).length) return 1 - p.side; return p.quiet >= 80 ? 'draw' : null; },
  key: (m) => m.path.join('-'),
  describe: (p, m) => m.path.map((i) => `${'abcdefgh'[i % N]}${N - Math.floor(i / N)}`).join(m.path.length > 2 || Math.abs((m.path[1] % N) - (m.path[0] % N)) === 2 ? 'x' : '-'),
  evaluate: (p, side) => { let s = 0; p.board.forEach((v, i) => { if (v === -1) return; const y = Math.floor(i / N); const val = isKing(v) ? 30 : 10 + (sideOf(v) === 0 ? (N - 1 - y) : y) * 0.5; s += sideOf(v) === side ? val : -val; }); return s; },
  orderMoves: (p, ms) => ms.slice().sort((a, b) => b.path.length - a.path.length),
  depth: { easy: 2, medium: 4, hard: 7 }, budget: { easy: 2000, medium: 30000, hard: 300000 },
});
