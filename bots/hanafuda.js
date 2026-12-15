'use strict';
// Claude for Koi-Koi. Easy plays a random card. Medium takes the most valuable capture it can and stops
// as soon as it scores. Hard weighs which cards build toward sets (and blocks the opponent's), avoids
// leaving a pair for the opponent to take, and calls Koi-Koi when it's well ahead with cards to spare.
const { yakuScore, VALUE } = require('../games/cards/hanafuda');
function worth(c, mine, theirs, level) {
  let v = VALUE[c.t];
  if (level === 'hard') {
    const gain = yakuScore([...mine, c]) - yakuScore(mine); const deny = yakuScore([...theirs, c]) - yakuScore(theirs);
    v += gain * 6 + deny * 3;
    if (['Sake cup', 'Moon', 'Cherry curtain', 'Boar', 'Deer', 'Butterflies'].includes(c.name)) v += 6;
  }
  return v;
}
function choose(v, me, level) {
  const other = v.players.find((q) => q !== me);
  const mine = v.taken[me]; const theirs = v.taken[other];
  if (v.phase === 'koi') {
    const pts = v.points[me];
    const goOn = level === 'easy' ? Math.random() < 0.3 : level === 'medium' ? false : v.hand.length >= 5 && pts <= 2 && v.points[other] === 0 && !v.koi[other];
    return goOn ? [{ type: 'koi' }, { type: 'stop' }] : [{ type: 'stop' }, { type: 'koi' }];
  }
  if (v.phase === 'choose') {
    const opts = v.field.filter((c) => v.pending.choose.includes(c.id)).sort((a, b) => worth(b, mine, theirs, level) - worth(a, mine, theirs, level));
    return opts.map((c) => ({ type: 'pick', pick: c.id }));
  }
  const moves = v.hand.map((c) => {
    const same = v.field.filter((x) => x.m === c.m);
    let score; let pick;
    if (!same.length) score = -worth(c, theirs, mine, level) * 0.4 - (level === 'hard' && v.hand.some((h) => h !== c && h.m === c.m) ? -2 : 0);
    else if (same.length === 2) { const best = [...same].sort((a, b) => worth(b, mine, theirs, level) - worth(a, mine, theirs, level))[0]; pick = best.id; score = worth(c, mine, theirs, level) + worth(best, mine, theirs, level); }
    else score = worth(c, mine, theirs, level) + same.reduce((a, x) => a + worth(x, mine, theirs, level), 0);
    return { a: { type: 'play', cardId: c.id, pick }, score };
  });
  if (level === 'easy') return moves.sort(() => Math.random() - 0.5).map((m) => m.a);
  return moves.sort((a, b) => b.score - a.score).map((m) => m.a);
}
module.exports = { hanafuda: { choose } };
