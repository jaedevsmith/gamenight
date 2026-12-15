'use strict';
// Claude for Whist, German Whist, Briscola, Sueca and Pitch. Sees only its own view.
// Easy: a random legal card. Medium: win a trick cheaply when it can, otherwise throw its lowest card.
// Hard: also lets the partner's winning trick ride, keeps trumps for when they matter, and in the
// point games (Briscola, Sueca, Pitch) weighs how many points are on the table.
const T = require('../games/cards/trick-games');

const POINTS = {
  briscola: (c) => ({ 14: 11, 3: 10, 13: 4, 12: 3, 11: 2 }[c.r] || 0),
  sueca: (c) => ({ 14: 11, 7: 10, 13: 4, 12: 3, 11: 2 }[c.r] || 0),
  pitch: (c) => ({ 10: 10, 14: 4, 13: 3, 12: 2, 11: 1 }[c.r] || 0),
};
const shuffled = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((x) => x[1]);
const plays = (cards) => cards.map((c) => ({ type: 'play', cardId: c.id }));

function choose(type) {
  const spec = T[type].trickSpec;
  const pts = POINTS[type] || (() => 0);
  const cost = (c, trump) => spec.power(c) + (c.s === trump ? 20 : 0) + pts(c) * 2;
  return (v, me, level) => {
    if (v.phase === 'bid' && type === 'tarneeb') {
      const suitLen = (x) => v.hand.filter((c) => c.s === x).length;
      const best = ['S', 'H', 'D', 'C'].sort((a, b) => (suitLen(b) * 2 + v.hand.filter((c) => c.s === b && c.r >= 12).length) - (suitLen(a) * 2 + v.hand.filter((c) => c.s === a && c.r >= 12).length))[0];
      if (v.awaitTrump) return [{ type: 'trump', suit: best }];
      // Count likely tricks: high cards plus length in the best suit; a partner is worth about two more.
      const tricks = v.hand.reduce((a, c) => a + (c.r === 14 ? 1 : c.r === 13 ? 0.7 : c.r === 12 && suitLen(c.s) >= 3 ? 0.35 : 0), 0) + Math.max(0, suitLen(best) - 3) * 0.8 + 2.5;
      const want = level === 'easy' ? (Math.random() < 0.35 ? 7 : 0) : Math.floor(tricks + (level === 'hard' ? 0.3 : 0));
      const top = v.high ? v.high.bid : 6;
      const partnerHas = v.high && v.high.p === v.partner;
      const out = [];
      if (want > top && want >= 7 && !(partnerHas && level === 'hard' && want < top + 2)) out.push({ type: 'bid', bid: Math.min(13, Math.max(top + 1, level === 'hard' ? top + 1 : want)) });
      out.push({ type: 'pass' });
      return out;
    }
    if (v.phase === 'bid' && type === 'manni') {
      // Swap for the unseen Manni when our hand is below average (an average hand is worth about 4).
      const worth = v.hand.reduce((a, c) => a + (c.r === 14 ? 1 : c.r === 13 ? 0.7 : c.r === 12 ? 0.4 : 0) + (v.trump && c.s === v.trump ? 0.35 : 0), 0);
      const swap = level === 'easy' ? Math.random() < 0.3 : worth < (level === 'hard' ? 3.3 : 2.8);
      return swap ? [{ type: 'swap' }, { type: 'keep' }] : [{ type: 'keep' }, { type: 'swap' }];
    }
    if (v.phase === 'bid') {
      const hand = v.hand;
      // Expected points if we name each suit trump: High, Low, Jack and a share of Game.
      const est = (s) => {
        const t = hand.filter((c) => c.s === s); if (!t.length) return 0;
        const hi = Math.max(...t.map((c) => c.r)); const lo = Math.min(...t.map((c) => c.r));
        return (hi === 14 ? 1 : hi === 13 ? 0.6 : hi === 12 ? 0.3 : 0) + (lo === 2 ? 0.9 : lo === 3 ? 0.5 : lo <= 5 ? 0.2 : 0)
          + (t.some((c) => c.r === 11) ? (t.length >= 3 ? 0.7 : 0.4) : 0) + (hand.some((c) => c.r === 10) ? 0.3 : 0) + Math.max(0, t.length - 2) * 0.25;
      };
      const best = Math.max(...['S', 'H', 'D', 'C'].map(est));
      const want = level === 'easy' ? (Math.random() < 0.5 ? 2 : 0) : best >= 3.4 ? 4 : best >= 2.6 ? 3 : best >= 1.9 ? 2 : 0;
      const isDealer = v.dealer === me;
      const top = v.high ? v.high.bid : 0;
      const out = [];
      if (want > top) out.push({ type: 'bid', bid: want });
      if (!isDealer || top) out.push({ type: 'pass' });
      for (const b of [2, 3, 4]) if (b > top) out.push({ type: 'bid', bid: b });
      return out;
    }
    const legal = v.hand.filter((c) => v.legal.includes(c.id));
    if (level === 'easy') return plays(shuffled(legal));
    const trump = v.trump;
    const wins = (c) => T.winnerOf([...v.trick, { p: me, card: c }], trump || c.s, spec.power) === me;
    const byCost = [...legal].sort((a, b) => cost(a, trump) - cost(b, trump));
    const last = v.trick.length === v.players.length - 1;
    const onTable = v.trick.reduce((a, t) => a + pts(t.card), 0);
    if (v.trick.length) {
      const current = T.winnerOf(v.trick, trump, spec.power);
      const partnerHas = v.partner && current === v.partner;
      if (level === 'hard' && partnerHas && (last || v.trick.length >= 2)) {
        // Partner is winning: feed points if it's safe, else throw something cheap.
        const feed = last ? [...legal].sort((a, b) => pts(b) - pts(a) || cost(a, trump) - cost(b, trump)) : byCost;
        return plays(feed);
      }
      const winners = byCost.filter(wins);
      const worthIt = level !== 'hard' || type === 'whist' || type === 'german-whist' || type === 'manni' || type === 'tarneeb' || onTable > 0 || last || !winners[0] || winners[0].s !== trump || pts(winners[0]) === 0;
      if (winners.length && worthIt) {
        // Don't spend a point card to win nothing unless we're last.
        return plays([winners[0], ...byCost.filter((c) => c !== winners[0])]);
      }
      return plays([...byCost].sort((a, b) => pts(a) - pts(b) || cost(a, trump) - cost(b, trump)));
    }
    // Leading.
    if (type === 'german-whist' && v.upcard && level === 'hard') {
      // Worth fighting for a good upcard; otherwise lead low.
      const good = v.upcard.r >= 11 || v.upcard.s === trump;
      const strong = [...legal].sort((a, b) => cost(b, trump) - cost(a, trump));
      return plays(good ? strong : byCost);
    }
    if (type === 'pitch' && !trump) {
      // Lead the top card of our longest, strongest suit; that sets trump.
      const score = (s) => v.hand.filter((c) => c.s === s).reduce((a, c) => a + c.r, 0);
      return plays([...legal].sort((a, b) => score(b.s) - score(a.s) || b.r - a.r));
    }
    // Lead aces and high plain cards first, low cards otherwise.
    const aces = legal.filter((c) => c.s !== trump && spec.power(c) >= spec.power({ r: 14, s: c.s }) - (type === 'briscola' || type === 'sueca' ? 0 : 0));
    return plays([...aces, ...byCost.filter((c) => !aces.includes(c) && pts(c) === 0), ...byCost.filter((c) => !aces.includes(c) && pts(c) > 0)]);
  };
}

module.exports = Object.fromEntries(['whist', 'german-whist', 'briscola', 'sueca', 'pitch', 'manni', 'tarneeb'].map((t) => [t, { choose: choose(t) }]));
