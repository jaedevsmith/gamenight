'use strict';
// Five Crowns bot: draws the discard when it makes the hand better, then throws the card that leaves
// the fewest unmelded points (using the same solver that scores the round), going out when it can.
const { solve, isMeld, cardPoints } = require('../games/five-crowns');

const isWild = (c, wr) => c.r === 0 || c.r === wr;

function bestDiscard(hand, wr) {
  let best = null;
  for (const c of hand) {
    if (isWild(c, wr) && hand.some((x) => !isWild(x, wr))) continue; // never throw a wild while there's anything else
    const rest = hand.filter((x) => x !== c);
    const pts = solve(rest, wr).points;
    // Tie-break: throw the higher card (it costs more if you're caught holding it).
    const key = pts * 100 - cardPoints(c, wr);
    if (!best || key < best.key) best = { card: c, pts, key };
  }
  if (!best) best = { card: hand[0], pts: solve(hand.slice(1), wr).points, key: 0 };
  return best;
}

// Easy: no solver. Keeps pairs and near-runs, throws the highest loose card, only grabs a wild from the pile.
function easyDiscard(hand, wr) {
  const loose = (c) => !hand.some((x) => x !== c && !isWild(x, wr) && (x.r === c.r || (x.s === c.s && Math.abs(x.r - c.r) <= 2)));
  const pool = hand.filter((c) => !isWild(c, wr));
  const ranked = (pool.length ? pool : hand).sort((a, b) => loose(b) - loose(a) || cardPoints(b, wr) - cardPoints(a, wr));
  return ranked[0];
}

function choose(v, me, level = 'hard') {
  const wr = v.wildRank;
  const hand = v.hand;
  if (level === 'easy') {
    if (v.phase === 'draw') return v.discardTop && isWild(v.discardTop, wr) ? [{ type: 'draw', from: 'discard' }, { type: 'draw', from: 'deck' }] : [{ type: 'draw', from: 'deck' }, { type: 'draw', from: 'discard' }];
    const c = easyDiscard([...hand], wr);
    const out = !v.wentOut && solve(hand.filter((x) => x !== c), wr).points === 0;
    return [{ type: 'discard', cardId: c.id, goOut: out }, { type: 'discard', cardId: c.id }, ...hand.map((x) => ({ type: 'discard', cardId: x.id }))];
  }
  if (v.phase === 'draw') {
    const top = v.discardTop;
    if (top) {
      if (isWild(top, wr)) return [{ type: 'draw', from: 'discard' }, { type: 'draw', from: 'deck' }];
      if (level === 'medium') return [{ type: 'draw', from: 'deck' }, { type: 'draw', from: 'discard' }]; // only hard reads the discard pile
      // Take it only if the hand after taking it and throwing something else is strictly better.
      const withTop = bestDiscard([...hand, top], wr);
      if (withTop.card !== top && withTop.pts < solve(hand, wr).points) return [{ type: 'draw', from: 'discard' }, { type: 'draw', from: 'deck' }];
    }
    return [{ type: 'draw', from: 'deck' }, { type: 'draw', from: 'discard' }];
  }
  const pick = bestDiscard(hand, wr);
  const opts = [];
  if (pick.pts === 0 && !v.wentOut) opts.push({ type: 'discard', cardId: pick.card.id, goOut: true });
  opts.push({ type: 'discard', cardId: pick.card.id });
  for (const c of hand) opts.push({ type: 'discard', cardId: c.id });
  return opts;
}

module.exports = { choose, isMeld };
