'use strict';
// Hive. No board: the pieces make it. Each player has a Queen Bee, 2 Beetles, 3 Grasshoppers, 2 Spiders
// and 3 Soldier Ants. On your turn place a new piece (touching only your own color, except for the very
// first placements) or move one already down. Your Queen must be placed by your fourth turn, and you
// can't move anything until she's down.
// The hive must always stay in one piece, even mid-move, and a piece can't squeeze through a gap it
// couldn't slide through.
//   Queen: one space. Beetle: one space, and can climb on top of the hive (a piece under a beetle can't
//   move). Grasshopper: jumps in a straight line over one or more pieces. Spider: exactly three spaces
//   around the hive. Ant: any number of spaces around the hive.
// Surround the other Queen on all six sides to win (both at once is a draw). No move: pass.
const { makeDuel } = require('../duel');
const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const K = (q, r) => `${q},${r}`;
const P = (k) => k.split(',').map(Number);
const nbrs = (k) => { const [q, r] = P(k); return DIRS.map(([dq, dr]) => K(q + dq, r + dr)); };
const START = { Q: 1, B: 2, G: 3, S: 2, A: 3 };
const top = (cells, k) => { const s = cells[k]; return s && s.length ? s[s.length - 1] : null; };
const occupied = (cells, k) => !!(cells[k] && cells[k].length);
function connectedWithout(cells, k) {
  const keys = Object.keys(cells).filter((x) => occupied(cells, x) && (x !== k || cells[x].length > 1));
  if (keys.length <= 1) return true;
  const seen = new Set([keys[0]]); const st = [keys[0]];
  while (st.length) { const c = st.pop(); for (const n of nbrs(c)) if (!seen.has(n) && keys.includes(n)) { seen.add(n); st.push(n); } }
  return seen.size === keys.length;
}
// Ground-level slide from a to b (a already lifted): b empty, touches the hive, and the gate is open.
function canSlide(cells, a, b) {
  if (occupied(cells, b)) return false;
  const na = nbrs(a); const nb = nbrs(b); const common = na.filter((x) => nb.includes(x));
  if (common.every((x) => occupied(cells, x))) return false;
  if (!common.some((x) => occupied(cells, x))) return false; // must keep contact while sliding
  return true;
}
function lift(cells, k) { const c = { ...cells }; c[k] = cells[k].slice(0, -1); if (!c[k].length) delete c[k]; return c; }
function pieceMoves(cells, k) {
  const pc = top(cells, k); const out = new Set();
  if (pc.t === 'B') {
    const c = lift(cells, k); const h = (x) => (c[x] ? c[x].length : 0);
    for (const n of nbrs(k)) {
      // Climbing or moving at height: the gate is the higher of the two shared neighbors.
      const common = nbrs(k).filter((x) => nbrs(n).includes(x));
      const gate = Math.min(...common.map(h)); const from = h(k) + 0; const to = h(n);
      if (Math.max(from, to) < gate && gate > 0) continue;
      if (to === 0 && from === 0) { if (canSlide(c, k, n)) out.add(n); }
      else if (to > 0 || from > 0) { if (to > 0 || nbrs(n).some((x) => x !== k && occupied(c, x)) || from > 0) out.add(n); }
    }
    return [...out];
  }
  if (pc.t === 'G') {
    const [q, r] = P(k);
    for (const [dq, dr] of DIRS) { let x = q + dq; let y = r + dr; if (!occupied(cells, K(x, y))) continue; while (occupied(cells, K(x, y))) { x += dq; y += dr; } out.add(K(x, y)); }
    return [...out];
  }
  const c = lift(cells, k);
  if (pc.t === 'Q') return nbrs(k).filter((n) => canSlide(c, k, n));
  if (pc.t === 'S') {
    const paths = [[k]];
    for (let step = 0; step < 3; step++) { const nx = []; for (const path of paths) { const at = path[path.length - 1]; for (const n of nbrs(at)) if (!path.includes(n) && canSlide(c, at, n)) nx.push([...path, n]); } paths.length = 0; paths.push(...nx); }
    for (const path of paths) out.add(path[3]);
    out.delete(k); return [...out];
  }
  // Ant
  const seen = new Set([k]); const st = [k];
  while (st.length) { const at = st.pop(); for (const n of nbrs(at)) if (!seen.has(n) && canSlide(c, at, n)) { seen.add(n); st.push(n); out.add(n); } }
  return [...out];
}
function genMoves(p) {
  const side = p.side; const cells = p.cells; const out = []; const hand = p.hands[side];
  const turn = p.turnNo[side];
  const keys = Object.keys(cells).filter((k) => occupied(cells, k));
  // Placements.
  const types = Object.keys(hand).filter((t) => hand[t] > 0);
  const mustQueen = turn === 3 && hand.Q > 0;
  let spots = [];
  if (!keys.length) spots = ['0,0'];
  else if (keys.length === 1) spots = nbrs(keys[0]);
  else {
    const set = new Set();
    for (const k of keys) if (top(cells, k).s === side) for (const n of nbrs(k)) if (!occupied(cells, n) && nbrs(n).every((x) => !occupied(cells, x) || top(cells, x).s === side)) set.add(n);
    spots = [...set];
  }
  for (const t of mustQueen ? ['Q'] : types) for (const to of spots) out.push({ place: t, to });
  // Moves (queen must be down).
  if (hand.Q === 0 && !mustQueen) {
    for (const k of keys) { const pc = top(cells, k); if (pc.s !== side) continue; if (!connectedWithout(cells, k)) continue; for (const to of pieceMoves(cells, k)) out.push({ from: k, to }); }
  }
  return out.length ? out : [{ pass: true }];
}
function queenLibs(p, side) {
  for (const k of Object.keys(p.cells)) if (p.cells[k].some((x) => x.t === 'Q' && x.s === side)) return nbrs(k).filter((n) => !occupied(p.cells, n)).length;
  return 6;
}
const surrounded = (p, side) => { for (const k of Object.keys(p.cells)) if (p.cells[k].some((x) => x.t === 'Q' && x.s === side)) return nbrs(k).every((n) => occupied(p.cells, n)); return false; };
const NAME = { Q: 'Queen', B: 'Beetle', G: 'Grasshopper', S: 'Spider', A: 'Ant' };
module.exports = makeDuel({
  type: 'hive', name: 'Hive', firstWord: 'plays White and goes first',
  init: () => ({ side: 0, cells: {}, hands: [{ ...START }, { ...START }], turnNo: [0, 0], plies: 0, last: null }),
  moves: genMoves,
  orderMoves: (p, ms) => ms.map((m) => { let s = 0; if (m.to) { const opp = 1 - p.side; for (const n of nbrs(m.to)) { const t = top(p.cells, n); if (t && t.t === 'Q' && t.s === opp) s += 10; } } if (m.place) s -= 1; return [s, m]; }).sort((a, b) => b[0] - a[0]).map((x) => x[1]),
  play: (p, m) => {
    const cells = { ...p.cells }; const hands = [{ ...p.hands[0] }, { ...p.hands[1] }]; const turnNo = p.turnNo.slice();
    if (m.place) { cells[m.to] = [...(cells[m.to] || []), { t: m.place, s: p.side }]; hands[p.side][m.place]--; }
    else if (m.from) { const pc = top(p.cells, m.from); cells[m.from] = p.cells[m.from].slice(0, -1); if (!cells[m.from].length) delete cells[m.from]; cells[m.to] = [...(cells[m.to] || []), pc]; }
    turnNo[p.side]++;
    return { side: 1 - p.side, cells, hands, turnNo, plies: p.plies + 1, last: m };
  },
  result: (p) => { const a = surrounded(p, 0); const b = surrounded(p, 1); if (a && b) return 'draw'; if (a) return 1; if (b) return 0; if (p.plies >= 300) return 'draw'; return null; },
  key: (m) => (m.pass ? 'pass' : m.place ? `p${m.place}@${m.to}` : `${m.from}>${m.to}`),
  describe: (p, m) => (m.pass ? 'passed' : m.place ? `placed a ${NAME[m.place]}` : `moved a ${NAME[top(p.cells, m.from).t]}`),
  evaluate: (p, side) => {
    const opp = 1 - side; let s = (6 - queenLibs(p, opp)) * 10 - (6 - queenLibs(p, side)) * 12;
    for (const k of Object.keys(p.cells)) { const t = top(p.cells, k); if (t.t === 'B') s += t.s === side ? 2 : -2; if (t.t === 'A') s += t.s === side ? 1.5 : -1.5; }
    if (p.hands[side].Q) s -= 3; return s;
  },
  depth: { easy: 1, medium: 1, hard: 2 }, budget: { easy: 300, medium: 3000, hard: 12000 }, easyRandom: 0.4,
});
