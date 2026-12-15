'use strict';
// Nine Men's Morris. Place your nine pieces in turn, then slide them along the lines to a neighboring
// empty point. Three in a line (a mill) lets you take one of the other player's pieces (not one in a mill
// unless they're all in mills). Down to three pieces, you can fly anywhere. Two pieces left, or no moves,
// loses. 100 moves with no mill is a draw.
const { makeDuel } = require('../duel');
// 24 points: outer square 0-7, middle 8-15, inner 16-23, each clockwise from top left.
const ADJ = [[1, 7], [0, 2, 9], [1, 3], [2, 4, 11], [3, 5], [4, 6, 13], [5, 7], [6, 0, 15], [9, 15], [8, 10, 1, 17], [9, 11], [10, 12, 3, 19], [11, 13], [12, 14, 5, 21], [13, 15], [14, 8, 7, 23], [17, 23], [16, 18, 9], [17, 19], [18, 20, 11], [19, 21], [20, 22, 13], [21, 23], [22, 16, 15]];
const MILLS = [];
for (let r = 0; r < 3; r++) for (let s = 0; s < 4; s++) MILLS.push([r * 8 + s * 2, r * 8 + s * 2 + 1, r * 8 + ((s * 2 + 2) % 8)]);
for (const k of [1, 3, 5, 7]) MILLS.push([k, k + 8, k + 16]);
const inMill = (b, i) => MILLS.some((m) => m.includes(i) && m.every((j) => b[j] === b[i]));
const count = (p, s) => p.board.filter((v) => v === s).length + p.hand[s];
function removals(b, victim) { const theirs = b.map((v, i) => (v === victim ? i : -1)).filter((i) => i >= 0); const free = theirs.filter((i) => !inMill(b, i)); return free.length ? free : theirs; }
function moves(p) {
  const out = [];
  const s = p.side;
  const targets = (b, at) => (removalNeeded(b, at, s) ? removals(b, 1 - s) : [null]);
  if (p.hand[s] > 0) {
    p.board.forEach((v, i) => { if (v === -1) { const b = p.board.slice(); b[i] = s; for (const t of targets(b, i)) out.push(t === null ? { to: i } : { to: i, take: t }); } });
    return out;
  }
  const fly = p.board.filter((v) => v === s).length === 3;
  p.board.forEach((v, i) => {
    if (v !== s) return;
    const dests = fly ? p.board.map((w, j) => (w === -1 ? j : -1)).filter((j) => j >= 0) : ADJ[i].filter((j) => p.board[j] === -1);
    for (const j of dests) { const b = p.board.slice(); b[i] = -1; b[j] = s; for (const t of targets(b, j)) out.push(t === null ? { from: i, to: j } : { from: i, to: j, take: t }); }
  });
  return out;
}
const removalNeeded = (b, at) => inMill(b, at);
module.exports = makeDuel({
  type: 'nine-mens-morris', name: "Nine Men's Morris", firstWord: 'plays white and goes first',
  init: () => ({ side: 0, board: Array(24).fill(-1), hand: [9, 9], quiet: 0 }),
  moves,
  play: (p, m) => { const b = p.board.slice(); const hand = p.hand.slice(); if (m.from !== undefined) b[m.from] = -1; else hand[p.side]--; b[m.to] = p.side; if (m.take !== undefined) b[m.take] = -1; return { side: 1 - p.side, board: b, hand, quiet: m.take !== undefined ? 0 : p.quiet + 1, last: m }; },
  result: (p) => { if (count(p, p.side) < 3) return 1 - p.side; if (!moves(p).length) return 1 - p.side; return p.quiet >= 100 ? 'draw' : null; },
  describe: (p, m) => `${m.from !== undefined ? `moved ${m.from + 1}→${m.to + 1}` : `placed on ${m.to + 1}`}${m.take !== undefined ? `, took ${m.take + 1}` : ''}`,
  evaluate: (p, side) => { const c = (s) => count(p, s); let s = (c(side) - c(1 - side)) * 20; for (const m of MILLS) { const me = m.filter((i) => p.board[i] === side).length; const them = m.filter((i) => p.board[i] === 1 - side).length; if (!them && me === 2) s += 4; if (!me && them === 2) s -= 5; } return s; },
  orderMoves: (p, ms) => ms.slice().sort((a, b) => (b.take !== undefined) - (a.take !== undefined)),
  depth: { easy: 1, medium: 3, hard: 4 }, budget: { easy: 1000, medium: 20000, hard: 120000 },
});
module.exports.ADJ = ADJ;
