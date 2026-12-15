'use strict';
// Chinese Checkers, two players on the six-pointed star (121 holes). Ten marbles each start in opposite
// points. On your turn move one marble: a step to a neighboring hole, or a chain of jumps over single
// marbles (yours or theirs) into the holes beyond. You can pass through, but not stop in, the four side
// points. First to fill the opposite point wins (if it's full and at least one marble there is yours,
// that counts). 400 moves without a winner is a draw.
const { makeDuel } = require('../duel');
const PTS = []; const IDX = new Map();
for (let r = -8; r <= 8; r++) for (let q = -8; q <= 8; q++) { const s = -q - r; if (Math.abs(s) > 8) continue; if (Math.max(q, r, s) <= 4 || Math.min(q, r, s) >= -4) { IDX.set(`${q},${r}`, PTS.length); PTS.push({ q, r, s }); } }
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]];
const at = (q, r) => IDX.get(`${q},${r}`);
const HOME = [PTS.map((p, i) => (p.r <= -5 ? i : -1)).filter((i) => i >= 0), PTS.map((p, i) => (p.r >= 5 ? i : -1)).filter((i) => i >= 0)];
const GOAL = [HOME[1], HOME[0]];
const SIDE = new Set(PTS.map((p, i) => (Math.max(p.q, p.r, p.s) > 4 || Math.min(p.q, p.r, p.s) < -4) && Math.abs(p.r) < 5 ? i : -1).filter((i) => i >= 0));
function destinations(board, from) {
  const p = PTS[from]; const out = new Set();
  for (const [dq, dr] of DIRS) { const j = at(p.q + dq, p.r + dr); if (j !== undefined && board[j] === -1) out.add(j); }
  const seen = new Set([from]); const stack = [from];
  while (stack.length) {
    const i = stack.pop(); const a = PTS[i];
    for (const [dq, dr] of DIRS) {
      const over = at(a.q + dq, a.r + dr); const land = at(a.q + 2 * dq, a.r + 2 * dr);
      if (over === undefined || land === undefined || board[over] === -1 || (board[land] !== -1 && land !== from) || seen.has(land)) continue;
      seen.add(land); out.add(land); stack.push(land);
    }
  }
  out.delete(from);
  return [...out];
}
const progress = (side, i) => (side === 0 ? PTS[i].r : -PTS[i].r); // higher is closer to the goal
module.exports = makeDuel({
  type: 'chinese-checkers', name: 'Chinese Checkers', firstWord: 'goes first',
  init: () => { const b = Array(PTS.length).fill(-1); for (const i of HOME[0]) b[i] = 0; for (const i of HOME[1]) b[i] = 1; return { side: 0, board: b, plies: 0, last: null }; },
  moves: (p) => {
    const out = [];
    p.board.forEach((c, i) => { if (c !== p.side) return; for (const j of destinations(p.board, i)) { if (SIDE.has(j)) continue; if (HOME[1 - p.side].includes(j) === false && HOME[p.side].includes(j) && !HOME[p.side].includes(i)) continue; out.push({ from: i, to: j }); } });
    return out;
  },
  orderMoves: (p, ms) => ms.map((m) => [progress(p.side, m.to) - progress(p.side, m.from), m]).sort((a, b) => b[0] - a[0]).map((x) => x[1]),
  play: (p, m) => { const b = p.board.slice(); b[m.to] = b[m.from]; b[m.from] = -1; return { side: 1 - p.side, board: b, plies: p.plies + 1, last: m }; },
  result: (p) => {
    for (const s of [0, 1]) { const g = GOAL[s]; if (g.every((i) => p.board[i] !== -1) && g.some((i) => p.board[i] === s)) return s; }
    return p.plies >= 400 ? 'draw' : null;
  },
  key: (m) => `${m.from}-${m.to}`,
  describe: (p, m) => { const d = Math.abs(PTS[m.to].r - PTS[m.from].r) + Math.abs(PTS[m.to].q - PTS[m.from].q); return d > 2 ? 'a jump' : 'a step'; },
  evaluate: (p, side) => {
    const sc = (s) => { let t = 0; let worst = 99; p.board.forEach((c, i) => { if (c !== s) return; const pr = progress(s, i); t += pr; worst = Math.min(worst, pr); if (GOAL[s].includes(i)) t += 2; t -= Math.abs(PTS[i].q + PTS[i].r / 2) * 0.15; }); return t + worst * 0.5; };
    return sc(side) - sc(1 - side);
  },
  viewExtra: () => ({ pts: PTS.map((x) => [x.q, x.r]), goal: GOAL }),
  depth: { easy: 1, medium: 2, hard: 2 }, budget: { easy: 300, medium: 8000, hard: 30000 }, easyRandom: 0.3,
});
