'use strict';
// Connect 4: drop discs into a 7 x 6 grid; four in a row across, down or diagonally wins.
const { makeDuel } = require('../duel');
const W = 7, H = 6;
const at = (b, x, y) => b[y * W + x];
function lines() { const out = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) { const c = []; for (let k = 0; k < 4; k++) { const a = x + dx * k; const b = y + dy * k; if (a < 0 || b < 0 || a >= W || b >= H) break; c.push(b * W + a); } if (c.length === 4) out.push(c); } return out; }
const LINES = lines();
const spec = {
  type: 'connect-4', name: 'Connect 4', firstWord: 'drops first (red)',
  init: () => ({ side: 0, board: Array(W * H).fill(-1) }),
  moves: (p) => [3, 2, 4, 1, 5, 0, 6].filter((x) => at(p.board, x, 0) === -1).map((x) => ({ col: x })),
  play: (p, m) => { const b = p.board.slice(); let y = H - 1; while (b[y * W + m.col] !== -1) y--; b[y * W + m.col] = p.side; return { side: 1 - p.side, board: b, lastCell: y * W + m.col }; },
  result: (p) => { for (const l of LINES) { const v = p.board[l[0]]; if (v !== -1 && l.every((i) => p.board[i] === v)) return v; } return p.board.every((v) => v !== -1) ? 'draw' : null; },
  describe: (p, m) => `column ${m.col + 1}`,
  evaluate: (p, side) => { let s = 0; for (const l of LINES) { let me = 0; let them = 0; for (const i of l) { if (p.board[i] === side) me++; else if (p.board[i] === 1 - side) them++; } if (!them) s += [0, 1, 6, 40][me] || 0; if (!me) s -= [0, 1, 7, 50][them] || 0; } for (let y = 0; y < H; y++) { if (p.board[y * W + 3] === side) s += 3; else if (p.board[y * W + 3] === 1 - side) s -= 3; } return s; },
  viewExtra: (p) => ({ win: (() => { for (const l of LINES) { const v = p.board[l[0]]; if (v !== -1 && l.every((i) => p.board[i] === v)) return l; } return null; })() }),
  depth: { easy: 2, medium: 4, hard: 7 }, budget: { easy: 3000, medium: 40000, hard: 400000 },
};
module.exports = makeDuel(spec);
