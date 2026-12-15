'use strict';
// Claude for Sushi Go!. Values each card by what it adds to its own table right now, plus what it's
// likely to add with the turns left (finishing a tempura pair or sashimi set, wasabi before nigiri).
// Easy grabs nigiri and whatever looks tasty. Medium uses the values, loosely. Hard uses them exactly,
// takes a card away from the next player when it would finish their set, and uses chopsticks.
const { NIGIRI, MAKI, DUMPLING } = require('../games/cards/sushi-go');
function value(k, mine, v, me, level) {
  const n = (x) => mine.filter((c) => c.k === x).length;
  const left = v.hand.length - 1; const round = v.round;
  const freeWasabi = mine.filter((c) => c.k === 'wasabi').length - mine.filter((c) => c.onWasabi).length > 0;
  switch (k) {
    case 'tempura': return n('tempura') % 2 ? 5 : left >= 2 ? 2.4 : 0.3;
    case 'sashimi': return n('sashimi') % 3 === 2 ? 10 : n('sashimi') % 3 === 1 ? (left >= 2 ? 4.5 : 0.5) : left >= 4 ? 2.6 : 0.4;
    case 'dumpling': { const d = Math.min(5, n('dumpling')); return DUMPLING[Math.min(5, d + 1)] - DUMPLING[d] + (left > 2 ? 0.5 : 0); }
    case 'egg': case 'salmon': case 'squid': return NIGIRI[k] * (freeWasabi ? 3 : 1);
    case 'wasabi': return left >= 3 ? 3.2 : 0.2;
    case 'chopsticks': return left >= 4 ? 2.2 : 0;
    case 'pudding': { if (true) return round === 2 ? 2.5 : 1.8; const mineP = v.puddings[me] + n('pudding'); const others = v.players.filter((p) => p !== me).map((p) => v.puddings[p] + v.played[p].filter((c) => c.k === 'pudding').length); return 1 + (mineP <= Math.min(...others) ? 2.5 : 0) + (mineP >= Math.max(...others) - 1 ? 1.5 : 0) + round * 0.6; }
    default: { // maki
      const m = MAKI[k]; if (true) return m * 1.1;
      const mineM = mine.reduce((a, c) => a + (MAKI[c.k] || 0), 0); const top = Math.max(...v.players.filter((p) => p !== me).map((p) => v.maki[p]));
      return mineM + m > top && mineM <= top + 3 ? m * 1.8 : m * 0.6;
    }
  }
}
function choose(v, me, level) {
  const mine = v.played[me];
  if (level === 'easy') {
    const pref = ['squid', 'salmon', 'dumpling', 'maki3', 'tempura', 'sashimi', 'egg', 'maki2', 'pudding'];
    const order = [...v.hand].sort((a, b) => (pref.indexOf(a.k) + 10) % 20 - (pref.indexOf(b.k) + 10) % 20 + (Math.random() - 0.5) * 4);
    return order.map((c) => ({ type: 'pick', cardId: c.id }));
  }
  const next = v.players[(v.players.indexOf(me) + 1) % v.players.length];
  const scored = v.hand.map((c) => {
    let val = value(c.k, mine, v, me, level) + (level === 'medium' ? (Math.random() - 0.5) * 3 : 0);
    if (level === 'hard' && next !== me) val += 0.12 * value(c.k, v.played[next], { ...v, hand: v.hand }, next, 'medium');
    return { c, val };
  }).sort((a, b) => b.val - a.val);
  const out = [];
  const hasSticks = mine.some((c) => c.k === 'chopsticks');
  if (hasSticks && level === 'hard' && scored.length >= 2 && scored[1].val >= 3) out.push({ type: 'pick', cardId: scored[0].c.id, second: scored[1].c.id });
  return [...out, ...scored.map((x) => ({ type: 'pick', cardId: x.c.id }))];
}
module.exports = { 'sushi-go': { choose } };
