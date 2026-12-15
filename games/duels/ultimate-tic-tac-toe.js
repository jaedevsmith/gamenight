'use strict';
// Ultimate Tic-Tac-Toe: nine small boards in a big one. The square you play in sends your opponent to
// the matching small board; if that board is won or full they can go anywhere. Win three small boards
// in a row.
const { makeDuel } = require('../duel');
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const win3 = (b) => { for (const l of LINES) if (b[l[0]] !== -1 && b[l[0]] !== 2 && l.every((i) => b[i] === b[l[0]])) return b[l[0]]; return null; };
module.exports = makeDuel({
  type: 'ultimate-tic-tac-toe', name: 'Ultimate Tic-Tac-Toe', firstWord: 'is X and goes first',
  init: () => ({ side: 0, cells: Array(81).fill(-1), big: Array(9).fill(-1), next: -1 }),
  moves: (p) => { const out = []; for (let b = 0; b < 9; b++) { if (p.big[b] !== -1) continue; if (p.next !== -1 && p.next !== b) continue; for (let i = 0; i < 9; i++) if (p.cells[b * 9 + i] === -1) out.push({ b, i }); } return out; },
  play: (p, m) => {
    const cells = p.cells.slice(); const big = p.big.slice();
    cells[m.b * 9 + m.i] = p.side;
    const small = cells.slice(m.b * 9, m.b * 9 + 9);
    const w = win3(small);
    if (w !== null) big[m.b] = w; else if (small.every((v) => v !== -1)) big[m.b] = 2; // 2 = full, nobody's
    return { side: 1 - p.side, cells, big, next: big[m.i] === -1 ? m.i : -1 };
  },
  result: (p) => { const w = win3(p.big); if (w !== null) return w; if (p.big.every((v) => v !== -1)) { const a = p.big.filter((v) => v === 0).length; const b = p.big.filter((v) => v === 1).length; return a > b ? 0 : b > a ? 1 : 'draw'; } return null; },
  describe: (p, m) => `board ${m.b + 1}, square ${m.i + 1}`,
  evaluate: (p, side) => { let s = 0; for (const l of LINES) { const me = l.filter((i) => p.big[i] === side).length; const them = l.filter((i) => p.big[i] === 1 - side).length; if (!them) s += [0, 4, 30][me] || 0; if (!me) s -= [0, 4, 30][them] || 0; } s += (p.big[4] === side ? 6 : p.big[4] === 1 - side ? -6 : 0); for (let b = 0; b < 9; b++) if (p.big[b] === -1) for (const l of LINES) { const me = l.filter((i) => p.cells[b * 9 + i] === side).length; const them = l.filter((i) => p.cells[b * 9 + i] === 1 - side).length; if (!them && me === 2) s += 2; if (!me && them === 2) s -= 2; } return s; },
  depth: { easy: 1, medium: 3, hard: 5 }, budget: { easy: 2000, medium: 20000, hard: 150000 },
});
