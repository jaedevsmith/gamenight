'use strict';
// Quoridor on a 9 x 9 board. Get your pawn to the far side. Each turn move one step (jumping straight
// over the other pawn if it's in the way, or to its side if a wall blocks the jump) or place one of
// your 10 walls (two squares long) to slow your opponent. Walls can't overlap or cross, and can never
// cut off a player's last path.
const { makeDuel } = require('../duel');
const N = 9;
// Walls: { x, y, o } with x, y in 0..7 = the corner below-right of square (x, y); o 'h' or 'v'.
function blocked(walls, x, y, dx, dy) {
  // Is the step from (x, y) by (dx, dy) crossing a wall?
  for (const w of walls) {
    if (w.o === 'h' && dy !== 0) { const row = dy > 0 ? y : y - 1; if (w.y === row && (w.x === x || w.x === x - 1)) return true; }
    if (w.o === 'v' && dx !== 0) { const col = dx > 0 ? x : x - 1; if (w.x === col && (w.y === y || w.y === y - 1)) return true; }
  }
  return false;
}
const inside = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
function pathLen(walls, from, goalY) {
  const seen = new Set([`${from.x},${from.y}`]); let q = [from]; let d = 0;
  while (q.length) { const nq = []; for (const c of q) { if (c.y === goalY) return d; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = c.x + dx; const y = c.y + dy; if (!inside(x, y) || blocked(walls, c.x, c.y, dx, dy)) continue; const k = `${x},${y}`; if (!seen.has(k)) { seen.add(k); nq.push({ x, y }); } } } q = nq; d++; }
  return Infinity;
}
const GOAL = [0, N - 1]; // side 0 starts at the bottom and heads for row 0
function pawnMoves(p) {
  const me = p.pawns[p.side]; const them = p.pawns[1 - p.side]; const out = [];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const x = me.x + dx; const y = me.y + dy;
    if (!inside(x, y) || blocked(p.walls, me.x, me.y, dx, dy)) continue;
    if (x === them.x && y === them.y) {
      const jx = x + dx; const jy = y + dy;
      if (inside(jx, jy) && !blocked(p.walls, x, y, dx, dy)) out.push({ to: { x: jx, y: jy } });
      else for (const [sx, sy] of dx ? [[0, 1], [0, -1]] : [[1, 0], [-1, 0]]) { const ax = x + sx; const ay = y + sy; if (inside(ax, ay) && !blocked(p.walls, x, y, sx, sy)) out.push({ to: { x: ax, y: ay } }); }
    } else out.push({ to: { x, y } });
  }
  return out;
}
function wallOk(p, w) {
  for (const o of p.walls) {
    if (o.x === w.x && o.y === w.y) return false; // same spot (same or crossing)
    if (o.o === w.o && o.o === 'h' && o.y === w.y && Math.abs(o.x - w.x) === 1) return false;
    if (o.o === w.o && o.o === 'v' && o.x === w.x && Math.abs(o.y - w.y) === 1) return false;
  }
  const walls = [...p.walls, w];
  return pathLen(walls, p.pawns[0], GOAL[0]) < Infinity && pathLen(walls, p.pawns[1], GOAL[1]) < Infinity;
}
function wallMoves(p) { if (!p.left[p.side]) return []; const out = []; for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++) for (const o of ['h', 'v']) { const w = { x, y, o }; if (wallOk(p, w)) out.push({ wall: w }); } return out; }
module.exports = makeDuel({
  type: 'quoridor', name: 'Quoridor', firstWord: 'starts at the bottom and goes first',
  init: () => ({ side: 0, pawns: [{ x: 4, y: N - 1 }, { x: 4, y: 0 }], walls: [], left: [10, 10] }),
  moves: (p) => [...pawnMoves(p), ...wallMoves(p)],
  play: (p, m) => { const pawns = p.pawns.map((x) => ({ ...x })); const left = p.left.slice(); let walls = p.walls; if (m.to) pawns[p.side] = { ...m.to }; else { walls = [...walls, m.wall]; left[p.side]--; } return { side: 1 - p.side, pawns, walls, left, ply: (p.ply || 0) + 1 }; },
  result: (p) => (p.pawns[0].y === GOAL[0] ? 0 : p.pawns[1].y === GOAL[1] ? 1 : (p.ply || 0) >= 300 ? 'draw' : null),
  describe: (p, m) => (m.to ? 'moved' : 'placed a wall'),
  evaluate: (p, side) => (pathLen(p.walls, p.pawns[1 - side], GOAL[1 - side]) - pathLen(p.walls, p.pawns[side], GOAL[side])) * 10 + (p.left[side] - p.left[1 - side]),
  orderMoves: (p, ms) => {
    // Pawn moves, plus walls that touch the opponent's neighborhood (searching all 128 is too slow).
    const o = p.pawns[1 - p.side];
    const pawn = ms.filter((m) => m.to);
    const walls = ms.filter((m) => m.wall && Math.abs(m.wall.x - o.x) <= 1 && Math.abs(m.wall.y - o.y + (p.side ? -1 : 0)) <= 2);
    return [...pawn, ...walls.slice(0, 16)];
  },
  depth: { easy: 1, medium: 2, hard: 3 }, budget: { easy: 300, medium: 3000, hard: 20000 },
});
module.exports.blocked = blocked;
