'use strict';
// Mancala (Kalah, 4 stones a pit). Pick up a pit on your side and sow counter-clockwise, skipping the
// other player's store. End in your store: go again. End in an empty pit on your side with stones
// opposite: capture both. When one side is empty, the other side's stones go to their owner. Most wins.
const { makeDuel } = require('../duel');
// pits 0-5 side 0, 6 = store 0, 7-12 side 1, 13 = store 1.
const STORE = [6, 13];
module.exports = makeDuel({
  type: 'mancala', name: 'Mancala', firstWord: 'goes first',
  options: [{ id: 'seeds', label: 'Stones per pit', choices: ['3', '4', '5', '6'], default: '4' }],
  init: (r) => { const n = Number(r.seeds || 4); const b = Array(14).fill(n); b[6] = 0; b[13] = 0; return { side: 0, pits: b }; },
  moves: (p) => { const base = p.side ? 7 : 0; const out = []; for (let i = base; i < base + 6; i++) if (p.pits[i]) out.push({ pit: i }); return out; },
  play: (p, m) => {
    const b = p.pits.slice(); let n = b[m.pit]; b[m.pit] = 0; let i = m.pit;
    while (n) { i = (i + 1) % 14; if (i === STORE[1 - p.side]) continue; b[i]++; n--; }
    let side = 1 - p.side;
    const mine = (k) => (p.side ? k >= 7 && k <= 12 : k >= 0 && k <= 5);
    if (i === STORE[p.side]) side = p.side;
    else if (mine(i) && b[i] === 1 && b[12 - i]) { b[STORE[p.side]] += b[12 - i] + 1; b[12 - i] = 0; b[i] = 0; }
    const empty0 = [0, 1, 2, 3, 4, 5].every((k) => !b[k]);
    const empty1 = [7, 8, 9, 10, 11, 12].every((k) => !b[k]);
    if (empty0 || empty1) { for (let k = 0; k < 6; k++) { b[6] += b[k]; b[k] = 0; b[13] += b[k + 7]; b[k + 7] = 0; } }
    return { side, pits: b, lastPit: i };
  },
  result: (p) => { const done = [0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12].every((k) => !p.pits[k]); if (!done) return null; return p.pits[6] > p.pits[13] ? 0 : p.pits[13] > p.pits[6] ? 1 : 'draw'; },
  describe: (p, m) => `pit ${(m.pit % 7) + 1}`,
  evaluate: (p, side) => p.pits[STORE[side]] - p.pits[STORE[1 - side]],
  winText: (p, r) => `${p.pits[STORE[r]]} to ${p.pits[STORE[1 - r]]}`,
  depth: { easy: 1, medium: 4, hard: 8 }, budget: { easy: 500, medium: 20000, hard: 300000 },
});
