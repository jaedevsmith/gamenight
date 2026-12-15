'use strict';
// Claude for Scopa, Escoba and Casino. Easy plays a random card and takes whatever the table gives it.
// Medium takes the capture worth the most. Hard also counts sweeps, avoids leaving an easy sweep for
// the next player, and keeps its point cards out of reach when it has to lay a card down.
const F = require('../games/cards/fishing');

const isPoint = (type, c) => (type === 'casino' ? (c.s === 'D' && c.r === 10) || (c.s === 'S' && c.r === 2) || c.r === 14 : (c.s === 'D') * 1 || c.r === 7);
function worth(type, cards) {
  return cards.reduce((a, c) => a + 1 + (type === 'casino'
    ? (c.s === 'D' && c.r === 10 ? 6 : 0) + (c.s === 'S' && c.r === 2 ? 3 : 0) + (c.r === 14 ? 3 : 0) + (c.s === 'S' ? 0.5 : 0)
    : (c.s === 'D' ? 1 : 0) + (c.r === 7 ? 2 : 0) + (c.r === 6 ? 0.7 : 0) + (c.s === 'D' && c.r === 7 ? 6 : 0)), 0);
}
function choose(type) {
  const S = F[type].fishSpec;
  return (v, me, level) => {
    const byId = new Map(v.table.map((c) => [c.id, c]));
    const moves = [];
    for (const card of v.hand) {
      const opts = v.captures[card.id] || [];
      for (const ids of opts) {
        const take = ids.map((id) => byId.get(id));
        const rest = v.table.filter((c) => !ids.includes(c.id));
        let score = worth(type, [card, ...take]) + (rest.length ? 0 : 8);
        if (level === 'hard' && rest.length) {
          // Can the next player sweep what's left with some card? Roughly: is the rest's total a single card value?
          const total = rest.reduce((a, c) => a + S.val(c), 0);
          if (type === 'escoba' ? total < 15 && total >= 5 : total <= 10 && rest.every((c) => !(c.r >= 11 && c.r <= 13)) ) score -= 3;
        }
        moves.push({ score, a: { type: 'play', cardId: card.id, take: ids } });
      }
      if (!opts.length || !S.mustCapture) {
        let score = -worth(type, [card]) * (level === 'hard' ? 1.5 : 1) - (opts.length ? 4 : 0);
        if (level === 'hard') {
          const total = v.table.reduce((a, c) => a + S.val(c), 0) + S.val(card);
          if (type === 'escoba' ? total === 15 || total < 15 && total >= 5 : total <= 10) score -= 3;
        }
        moves.push({ score, a: { type: 'play', cardId: card.id, trail: true } });
      }
    }
    if (level === 'easy') return moves.map((m) => [Math.random(), m]).sort((x, y) => x[0] - y[0]).map((x) => x[1].a);
    return moves.sort((x, y) => y.score - x.score).map((m) => m.a);
  };
}
module.exports = Object.fromEntries(['scopa', 'escoba', 'casino'].map((t) => [t, { choose: choose(t) }]));
