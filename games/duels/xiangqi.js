'use strict';
// Xiangqi (Chinese chess). 9 × 10 points; Red (bottom) moves first. Pieces: general, advisors, elephants,
// horses, chariots, cannons, soldiers.
//   General: one step along a line, inside the palace. Advisor: one step diagonally, inside the palace.
//   Elephant: exactly two points diagonally, not across the river, blocked if the point between is taken.
//   Horse: one step straight then one diagonally outward; blocked if the first point is taken.
//   Chariot: any distance along a line. Cannon: moves like a chariot, but captures by jumping exactly one
//   piece. Soldier: one step forward; after crossing the river, also sideways.
// The two generals may never face each other on an open file. You may not leave your general in check.
// No legal move (checkmate or stalemate) loses. 300 moves without a result is a draw.
const { makeDuel } = require('../duel');
// Board index = rank * 9 + file. Rank 0 is Red's back rank. Pieces: 'K','A','E','H','R','C','P' with side.
const VAL = { K: 10000, R: 9, C: 4.5, H: 4, E: 2, A: 2, P: 1 };
const inPalace = (side, f, r) => f >= 3 && f <= 5 && (side === 0 ? r <= 2 : r >= 7);
function init() {
  const b = Array(90).fill(null);
  const back = ['R', 'H', 'E', 'A', 'K', 'A', 'E', 'H', 'R'];
  back.forEach((t, f) => { b[f] = { t, s: 0 }; b[81 + f] = { t, s: 1 }; });
  b[2 * 9 + 1] = { t: 'C', s: 0 }; b[2 * 9 + 7] = { t: 'C', s: 0 }; b[7 * 9 + 1] = { t: 'C', s: 1 }; b[7 * 9 + 7] = { t: 'C', s: 1 };
  for (const f of [0, 2, 4, 6, 8]) { b[3 * 9 + f] = { t: 'P', s: 0 }; b[6 * 9 + f] = { t: 'P', s: 1 }; }
  return { side: 0, board: b, plies: 0, last: null };
}
function pseudo(b, side) {
  const out = []; const fwd = side === 0 ? 1 : -1;
  const add = (from, f, r) => { if (f < 0 || f > 8 || r < 0 || r > 9) return; const to = r * 9 + f; const c = b[to]; if (c && c.s === side) return; out.push({ from, to }); };
  for (let i = 0; i < 90; i++) {
    const pc = b[i]; if (!pc || pc.s !== side) continue; const f = i % 9; const r = (i / 9) | 0;
    switch (pc.t) {
      case 'K': for (const [df, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inPalace(side, f + df, r + dr)) add(i, f + df, r + dr); break;
      case 'A': for (const [df, dr] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) if (inPalace(side, f + df, r + dr)) add(i, f + df, r + dr); break;
      case 'E': for (const [df, dr] of [[2, 2], [2, -2], [-2, 2], [-2, -2]]) { const nf = f + df; const nr = r + dr; if (nf < 0 || nf > 8 || nr < 0 || nr > 9) continue; if (side === 0 ? nr > 4 : nr < 5) continue; if (b[(r + dr / 2) * 9 + f + df / 2]) continue; add(i, nf, nr); } break;
      case 'H': for (const [df, dr, lf, lr] of [[1, 2, 0, 1], [-1, 2, 0, 1], [1, -2, 0, -1], [-1, -2, 0, -1], [2, 1, 1, 0], [2, -1, 1, 0], [-2, 1, -1, 0], [-2, -1, -1, 0]]) { const lf2 = f + lf; const lr2 = r + lr; if (lf2 < 0 || lf2 > 8 || lr2 < 0 || lr2 > 9 || b[lr2 * 9 + lf2]) continue; add(i, f + df, r + dr); } break;
      case 'R': case 'C': for (const [df, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let nf = f + df; let nr = r + dr; let screen = false;
        while (nf >= 0 && nf <= 8 && nr >= 0 && nr <= 9) {
          const to = nr * 9 + nf; const c = b[to];
          if (pc.t === 'R') { if (c) { if (c.s !== side) out.push({ from: i, to }); break; } out.push({ from: i, to }); }
          else if (!screen) { if (c) screen = true; else out.push({ from: i, to }); }
          else if (c) { if (c.s !== side) out.push({ from: i, to }); break; }
          nf += df; nr += dr;
        }
      } break;
      case 'P': add(i, f, r + fwd); if (side === 0 ? r >= 5 : r <= 4) { add(i, f - 1, r); add(i, f + 1, r); } break;
      default: break;
    }
  }
  return out;
}
function apply(b, m) { const n = b.slice(); n[m.to] = n[m.from]; n[m.from] = null; return n; }
function generalsFace(b) {
  const k0 = b.findIndex((c) => c && c.t === 'K' && c.s === 0); const k1 = b.findIndex((c) => c && c.t === 'K' && c.s === 1);
  if (k0 < 0 || k1 < 0 || k0 % 9 !== k1 % 9) return false;
  for (let i = k0 + 9; i < k1; i += 9) if (b[i]) return false;
  return true;
}
function inCheck(b, side) {
  const k = b.findIndex((c) => c && c.t === 'K' && c.s === side); if (k < 0) return true;
  if (generalsFace(b)) return true;
  return pseudo(b, 1 - side).some((m) => m.to === k);
}
function legal(p) { return pseudo(p.board, p.side).filter((m) => { const n = apply(p.board, m); return !inCheck(n, p.side); }); }
const FILES = 'abcdefghi';
const NAMES = { K: 'General', A: 'Advisor', E: 'Elephant', H: 'Horse', R: 'Chariot', C: 'Cannon', P: 'Soldier' };
module.exports = makeDuel({
  type: 'xiangqi', name: 'Xiangqi', firstWord: 'plays Red and moves first',
  init,
  moves: legal,
  orderMoves: (p, ms) => ms.map((m) => [p.board[m.to] ? VAL[p.board[m.to].t] * 10 - VAL[p.board[m.from].t] : 0, m]).sort((a, b) => b[0] - a[0]).map((x) => x[1]),
  play: (p, m) => ({ side: 1 - p.side, board: apply(p.board, m), plies: p.plies + 1, last: m }),
  result: (p) => { if (!legal(p).length) return 1 - p.side; if (p.plies >= 300) return 'draw'; return null; },
  key: (m) => `${m.from}-${m.to}`,
  describe: (p, m) => { const pc = p.board[m.from]; const cap = p.board[m.to]; return `${NAMES[pc.t]} ${FILES[m.from % 9]}${((m.from / 9) | 0) + 1}${cap ? 'x' : '-'}${FILES[m.to % 9]}${((m.to / 9) | 0) + 1}`; },
  evaluate: (p, side) => {
    let s = 0;
    p.board.forEach((c, i) => { if (!c) return; let v = VAL[c.t]; const r = (i / 9) | 0; if (c.t === 'P' && (c.s === 0 ? r >= 5 : r <= 4)) v += 1; if (c.t === 'H' || c.t === 'C') v += 0.1 * (4 - Math.abs((i % 9) - 4)) / 4; s += c.s === side ? v : -v; });
    return s;
  },
  viewExtra: (p) => ({ check: inCheck(p.board, p.side) }),
  depth: { easy: 1, medium: 2, hard: 3 }, budget: { easy: 2000, medium: 15000, hard: 60000 }, easyRandom: 0.3,
});
