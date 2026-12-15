'use strict';
// The Royal Game of Ur. Seven pieces each race along a 14-square path and off the board. Roll four
// two-sided dice (0-4) and move one piece that many squares. Land exactly to bear off. Squares 5-12 are
// shared: landing on an opponent there sends it back to the start, except on the middle rosette, which is
// safe. Landing on a rosette (squares 4, 8 and 14) gives you another roll. You can't land on your own piece.
// Roll 0 or have no move and the turn passes.
const { makeDuel } = require('../duel');
const roll = () => [0, 0, 0, 0].reduce((a) => a + (Math.random() < 0.5 ? 1 : 0), 0);
const ROSETTE = new Set([4, 8, 14]);
const shared = (q) => q >= 5 && q <= 12;
module.exports = makeDuel({
  type: 'royal-ur', name: 'Royal Game of Ur', firstWord: 'rolls first',
  init: () => ({ side: 0, pieces: [Array(7).fill(0), Array(7).fill(0)], roll: roll() }),
  moves: (p) => {
    const out = []; const me = p.pieces[p.side]; const them = p.pieces[1 - p.side]; const r = p.roll;
    if (r === 0) return [{ pass: true }];
    const seen = new Set();
    for (const from of me) {
      if (from === 15 || seen.has(from)) continue; seen.add(from);
      const to = from + r; if (to > 15) continue;
      if (to < 15 && me.includes(to)) continue;
      if (to === 8 && them.includes(8)) continue;
      out.push({ from, to });
    }
    return out.length ? out : [{ pass: true }];
  },
  play: (p, m) => {
    const pieces = [p.pieces[0].slice(), p.pieces[1].slice()];
    let again = false; let hit = false;
    if (!m.pass) {
      const me = pieces[p.side]; me[me.indexOf(m.from)] = m.to;
      if (shared(m.to)) { const t = pieces[1 - p.side]; const i = t.indexOf(m.to); if (i >= 0) { t[i] = 0; hit = true; } }
      again = ROSETTE.has(m.to);
    }
    const side = again ? p.side : 1 - p.side;
    return { side, pieces, roll: roll(), last: m.pass ? null : m, hit, lastRoll: p.roll, lastSide: p.side };
  },
  result: (p) => (p.pieces[0].every((x) => x === 15) ? 0 : p.pieces[1].every((x) => x === 15) ? 1 : null),
  key: (m) => (m.pass ? 'pass' : `${m.from}-${m.to}`),
  describe: (p, m) => (m.pass ? `rolled ${p.roll}, no move` : `rolled ${p.roll}: ${m.from === 0 ? 'entered a piece' : `moved from ${m.from}`}${m.to === 15 ? ' off the board' : ` to ${m.to}`}`),
  evaluate: (p, side) => {
    const score = (s) => p.pieces[s].reduce((a, x) => a + x * 2 + (x === 15 ? 10 : 0) + (x === 8 ? 4 : 0) - (shared(x) && x !== 8 ? 2 : 0), 0);
    return score(side) - score(1 - side) + (p.side === side ? 3 : 0);
  },
  depth: { easy: 1, medium: 1, hard: 2 }, budget: { easy: 50, medium: 500, hard: 5000 }, easyRandom: 0.5,
});
