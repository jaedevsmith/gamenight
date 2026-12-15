'use strict';
// Senet, one popular reconstruction (after Kendall). 30 squares in three rows, snaking. Five pieces each,
// starting on squares 1-10 (alternating). Throw four sticks: the number of light sides up moves you 1-4,
// and none up moves 5. Throws of 1, 4 and 5 give another throw.
// Move a piece forward; you can't land on your own piece. Land on a lone opposing piece to swap places
// with it; two or more of theirs in a row protect each other, and three in a row can't be passed.
// Square 15 is rebirth. Every piece must stop exactly on 26 (happiness) before going on. 27 is water:
// land there and go back to 15. From 26 a throw of 5 bears off; from 28, 29 and 30 you need exactly
// 3, 2 or 1. First to bear off all five wins. No move: the turn passes.
const { makeDuel } = require('../duel');
const toss = () => { const n = [0, 0, 0, 0].reduce((a) => a + (Math.random() < 0.5 ? 1 : 0), 0); return n === 0 ? 5 : n; };
const OFF = 31;
function at(p, sq) { if (p.pieces[0].includes(sq)) return 0; if (p.pieces[1].includes(sq)) return 1; return -1; }
const protectedSq = (p, sq, s) => at(p, sq) === s && (at(p, sq - 1) === s || at(p, sq + 1) === s);
function blocked(p, from, to, me) {
  // Three opposing pieces in a row anywhere strictly between can't be passed.
  for (let q = from + 1; q + 2 < to; q++) if (at(p, q) === 1 - me && at(p, q + 1) === 1 - me && at(p, q + 2) === 1 - me) return true;
  return false;
}
module.exports = makeDuel({
  type: 'senet', name: 'Senet', firstWord: 'throws first',
  init: () => ({ side: 0, pieces: [[1, 3, 5, 7, 9], [2, 4, 6, 8, 10]], roll: toss() }),
  moves: (p) => {
    const me = p.side; const r = p.roll; const out = [];
    for (const from of [...new Set(p.pieces[me])]) {
      if (from === OFF) continue;
      let to = from + r;
      if (from < 26 && to > 26) continue; // must stop on 26
      if (from === 26) { if (r === 5) to = OFF; else if (r < 5) to = 26 + r; }
      else if (from >= 28) { if (r === 31 - from) to = OFF; else continue; }
      else if (from === 27) continue;
      if (to !== OFF && to > 30) continue;
      if (to !== OFF) {
        const o = at(p, to);
        if (o === me) continue;
        if (o === 1 - me && protectedSq(p, to, 1 - me)) continue;
      }
      if (blocked(p, from, to === OFF ? 31 : to, me)) continue;
      out.push({ from, to });
    }
    return out.length ? out : [{ pass: true }];
  },
  play: (p, m) => {
    const pieces = [p.pieces[0].slice(), p.pieces[1].slice()]; const me = p.side;
    if (!m.pass) {
      const mine = pieces[me]; const i = mine.indexOf(m.from);
      if (m.to !== OFF) { const t = pieces[1 - me]; const j = t.indexOf(m.to); if (j >= 0) t[j] = m.from; }
      mine[i] = m.to === 27 ? 15 : m.to;
      if (m.to === 27 && pieces[1 - me].includes(15)) { const t = pieces[1 - me]; t[t.indexOf(15)] = 14; }
    }
    const again = [1, 4, 5].includes(p.roll);
    return { side: again ? me : 1 - me, pieces, roll: toss(), last: m.pass ? null : m, lastRoll: p.roll, lastSide: me };
  },
  result: (p) => (p.pieces[0].every((x) => x === OFF) ? 0 : p.pieces[1].every((x) => x === OFF) ? 1 : null),
  key: (m) => (m.pass ? 'pass' : `${m.from}-${m.to}`),
  describe: (p, m) => (m.pass ? `threw ${p.roll}, no move` : `threw ${p.roll}: ${m.from} → ${m.to === 31 ? 'off' : m.to === 27 ? 'water (back to 15)' : m.to}`),
  evaluate: (p, side) => { const sc = (s) => p.pieces[s].reduce((a, x) => a + (x === OFF ? 40 : x) + (protectedSq(p, x, s) ? 2 : 0), 0); return sc(side) - sc(1 - side); },
  depth: { easy: 1, medium: 1, hard: 2 }, budget: { easy: 50, medium: 500, hard: 5000 }, easyRandom: 0.5,
});
