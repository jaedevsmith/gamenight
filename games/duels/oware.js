'use strict';
// Oware (abapa): 12 pits of 4 seeds, no stores in play. Sow counter-clockwise from one of your pits,
// skipping the pit you started from. If your last seed makes 2 or 3 in an opponent pit, capture it, and
// keep capturing backwards while those pits are 2 or 3. You must leave your opponent something to play
// if you can. Over 24 captured wins; if a side can't move, the rest goes to the other player.
const { makeDuel } = require('../duel');
function sow(p, m) {
  const b = p.pits.slice(); let n = b[m.pit]; b[m.pit] = 0; let i = m.pit;
  while (n) { i = (i + 1) % 12; if (i === m.pit) continue; b[i]++; n--; }
  const theirs = (k) => (p.side ? k < 6 : k >= 6);
  const caps = [];
  let k = i;
  while (theirs(k) && (b[k] === 2 || b[k] === 3)) { caps.push(k); k = (k + 11) % 12; }
  // A capture that would take every seed the opponent has is forfeited (grand slam rule).
  const left = [0, 1, 2, 3, 4, 5].map((x) => (p.side ? x : x + 6)).filter((x) => !caps.includes(x)).reduce((a, x) => a + b[x], 0);
  const got = left ? caps.reduce((a, x) => a + b[x], 0) : 0;
  if (left) for (const x of caps) b[x] = 0;
  const store = p.store.slice(); store[p.side] += got;
  return { side: 1 - p.side, pits: b, store, lastPit: i, ply: (p.ply || 0) + 1 };
}
const oppEmpty = (b, side) => [0, 1, 2, 3, 4, 5].every((x) => !b[side ? x : x + 6]);
function moves(p) {
  const base = p.side ? 6 : 0;
  const all = []; for (let i = base; i < base + 6; i++) if (p.pits[i]) all.push({ pit: i });
  const feeding = all.filter((m) => !oppEmpty(sow(p, m).pits, p.side));
  return oppEmpty(p.pits, p.side) ? (feeding.length ? feeding : []) : all;
}
module.exports = makeDuel({
  type: 'oware', name: 'Oware', firstWord: 'goes first',
  init: () => ({ side: 0, pits: Array(12).fill(4), store: [0, 0] }),
  moves,
  // Endless circling: after 300 moves each side keeps what's on its own side.
  play: (p, m) => { const n = sow(p, m); if (n.ply >= 300) { n.store = n.store.slice(); for (let k = 0; k < 12; k++) n.store[k < 6 ? 0 : 1] += n.pits[k]; n.pits = Array(12).fill(0); n.over = true; return n; } if (!moves(n).length) { const rest = n.pits.reduce((a, x) => a + x, 0); n.store = n.store.slice(); n.store[1 - n.side] += rest; n.pits = Array(12).fill(0); n.over = true; } return n; },
  result: (p) => { if (p.store[0] > 24) return 0; if (p.store[1] > 24) return 1; if (p.over || p.pits.every((x) => !x)) return p.store[0] > p.store[1] ? 0 : p.store[1] > p.store[0] ? 1 : 'draw'; return null; },
  describe: (p, m) => `pit ${(m.pit % 6) + 1}`,
  evaluate: (p, side) => p.store[side] - p.store[1 - side],
  winText: (p, r) => `${p.store[r]} to ${p.store[1 - r]}`,
  depth: { easy: 1, medium: 4, hard: 7 }, budget: { easy: 500, medium: 20000, hard: 250000 },
});
