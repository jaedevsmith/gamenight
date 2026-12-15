'use strict';
// Hus (Namibian four-row mancala). Each player owns two rows of eight pits (their inner row faces the
// opponent). Two seeds in every outer pit and in the right-hand four inner pits. Pick up a pit with at least two seeds and sow one by one
// anticlockwise around your own two rows. If the last seed lands in an occupied pit, pick that pit up
// and keep sowing (relay). If it lands in your inner row and the opponent's inner pit opposite holds
// seeds, capture that pit and the outer pit behind it, and sow the captured seeds onward. The move ends
// when the last seed lands in an empty pit. A player who can't move loses.
const { makeDuel } = require('../duel');
// Each side: ring of 16 pits; index 0-7 inner row (left to right from that player's view), 8-15 outer row
// (right to left), so sowing goes 0..15 around. Opposite of inner pit i is the opponent's inner pit 7 - i.
module.exports = makeDuel({
  type: 'hus', name: 'Hus', firstWord: 'goes first',
  init: () => { const r = () => Array.from({ length: 16 }, (_, i) => (i >= 8 || i >= 4 ? 2 : 0)); return { side: 0, rings: [r(), r()] }; },
  moves: (p) => { const out = []; p.rings[p.side].forEach((n, i) => { if (n >= 2) out.push({ pit: i }); }); return out; },
  play: (p, m) => {
    const rings = [p.rings[0].slice(), p.rings[1].slice()]; const me = rings[p.side]; const them = rings[1 - p.side];
    let i = m.pit; let hand = me[i]; me[i] = 0; let laps = 0; let captured = 0;
    while (hand > 0 && laps < 400) {
      laps++;
      i = (i + 1) % 16; me[i]++; hand--;
      if (hand === 0 && me[i] > 1) {
        if (i < 8 && them[7 - i] > 0) { const take = them[7 - i] + them[8 + i]; captured += take; them[7 - i] = 0; them[8 + i] = 0; hand = take; continue; }
        hand = me[i]; me[i] = 0;
      }
    }
    return { side: 1 - p.side, rings, lastPit: i, captured, lastSide: p.side };
  },
  result: (p) => { const can = (s) => p.rings[s].some((n) => n >= 2); if (!can(p.side)) return 1 - p.side; return null; },
  describe: (p, m) => `pit ${m.pit + 1}`,
  evaluate: (p, side) => { const tot = (s) => p.rings[s].reduce((a, n) => a + n, 0); const mob = (s) => p.rings[s].filter((n) => n >= 2).length; return tot(side) - tot(1 - side) + (mob(side) - mob(1 - side)) * 0.5; },
  depth: { easy: 1, medium: 2, hard: 4 }, budget: { easy: 100, medium: 3000, hard: 40000 }, easyRandom: 0.4,
});
