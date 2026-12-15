'use strict';
// Tic-Tac-Toe: three in a row on a 3 x 3 grid.
const { makeDuel } = require('../duel');
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const winner = (b) => { for (const l of LINES) if (b[l[0]] !== -1 && l.every((i) => b[i] === b[l[0]])) return b[l[0]]; return null; };
module.exports = makeDuel({
  type: 'tic-tac-toe', name: 'Tic-Tac-Toe', firstWord: 'is X and goes first',
  init: () => ({ side: 0, board: Array(9).fill(-1) }),
  moves: (p) => p.board.map((v, i) => (v === -1 ? { cell: i } : null)).filter(Boolean),
  play: (p, m) => { const b = p.board.slice(); b[m.cell] = p.side; return { side: 1 - p.side, board: b }; },
  result: (p) => { const w = winner(p.board); return w !== null ? w : p.board.every((v) => v !== -1) ? 'draw' : null; },
  describe: (p, m) => `${p.side ? 'O' : 'X'} in ${['top left', 'top', 'top right', 'left', 'middle', 'right', 'bottom left', 'bottom', 'bottom right'][m.cell]}`,
  evaluate: () => 0, depth: { easy: 1, medium: 2, hard: 9 }, easyRandom: 0.5, budget: { easy: 100, medium: 1000, hard: 1e6 },
  viewExtra: (p) => ({ win: LINES.find((l) => p.board[l[0]] !== -1 && l.every((i) => p.board[i] === p.board[l[0]])) || null }),
});
