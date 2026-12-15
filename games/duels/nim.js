'use strict';
// Nim: rows of matches (1, 3, 5, 7). Take any number from one row. Whoever takes the last match loses
// (or wins, if you play the "last one wins" house rule).
const { makeDuel } = require('../duel');
module.exports = makeDuel({
  type: 'nim', name: 'Nim', firstWord: 'goes first',
  options: [{ id: 'lastWins', label: 'Taking the last match wins (instead of loses)', default: false }],
  init: (r) => ({ side: 0, rows: [1, 3, 5, 7], lastWins: !!r.lastWins }),
  moves: (p) => { const out = []; p.rows.forEach((n, r) => { for (let k = 1; k <= n; k++) out.push({ row: r, take: k }); }); return out; },
  play: (p, m) => { const rows = p.rows.slice(); rows[m.row] -= m.take; return { side: 1 - p.side, rows, lastWins: p.lastWins, lastMover: p.side }; },
  result: (p) => (p.rows.every((n) => !n) ? (p.lastWins ? p.lastMover : 1 - p.lastMover) : null),
  describe: (p, m) => `took ${m.take} from row ${m.row + 1}`,
  // Perfect play is known: Claude Hard looks it up.
  evaluate: (p, side) => { const x = p.rows.reduce((a, n) => a ^ n, 0); const big = p.rows.filter((n) => n > 1).length; const good = p.lastWins ? x !== 0 : big ? x !== 0 : x === 0; return (p.side === side ? 1 : -1) * (good ? 10 : -10); },
  depth: { easy: 1, medium: 1, hard: 2 }, easyRandom: 0.6,
});
