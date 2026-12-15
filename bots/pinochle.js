'use strict';
// Claude for Pinochle. For bidding it works out its meld with each suit as trump, adds the tricks it can
// expect (aces and long trump) and a share for its partner, and bids up to that. Easy bids on a hunch.
// In play it follows the must-beat rules (the engine lists what's legal), wins tricks cheaply, feeds
// counters to its partner's winning trick, and throws its lowest cards otherwise.
const { meld, POWER } = require('../games/cards/pinochle');
const isCounter = (c) => c.r === 14 || c.r === 10 || c.r === 13;
function estimate(hand, s) {
  const m = meld(hand, s).total; const tr = hand.filter((c) => c.s === s).length; const aces = hand.filter((c) => c.r === 14).length;
  return m + aces * 1.6 + Math.max(0, tr - 3) * 1.8 + 8; // 8 for partner's meld and counters
}
function choose(v, me, level) {
  if (v.phase === 'bid') {
    const best = Math.max(...['S', 'H', 'D', 'C'].map((s) => estimate(v.hand, s)));
    const cap = level === 'easy' ? 20 + Math.floor(Math.random() * 10) : Math.floor(best - (level === 'medium' ? 2 : 0));
    const min = v.high ? v.high.bid + 1 : 20;
    const partnerHigh = v.high && v.high.p === v.partner;
    const out = [];
    if (min <= cap && !(partnerHigh && level === 'hard' && min > cap - 4)) out.push({ type: 'bid', bid: level === 'hard' ? min : Math.min(cap, min + (min < 25 ? 1 : 0)) });
    out.push({ type: 'pass' }, { type: 'bid', bid: min });
    return out;
  }
  if (v.phase === 'trump') {
    const order = ['S', 'H', 'D', 'C'].sort((a, b) => estimate(v.hand, b) - estimate(v.hand, a));
    return order.map((s) => ({ type: 'trump', suit: s }));
  }
  const legal = v.hand.filter((c) => v.legal.includes(c.id));
  const act = (c) => ({ type: 'play', cardId: c.id });
  if (level === 'easy') return legal.sort(() => Math.random() - 0.5).map(act);
  const pw = (c) => POWER[c.r] + (c.s === v.trump ? 10 : 0);
  const asc = [...legal].sort((a, b) => pw(a) - pw(b) + (isCounter(a) ? 3 : 0) - (isCounter(b) ? 3 : 0));
  if (!v.trick.length) {
    const aces = legal.filter((c) => c.r === 14 && c.s !== v.trump);
    return [...aces, ...asc].map(act);
  }
  const win = (tr) => { let b = tr[0]; for (const t of tr.slice(1)) { const x = t.card; const y = b.card; if ((x.s === y.s && POWER[x.r] > POWER[y.r]) || (x.s === v.trump && y.s !== v.trump)) b = t; } return b; };
  const cur = win(v.trick);
  if (cur.p === v.partner) {
    const safe = v.trick.length === 3 || (level === 'hard' && POWER[cur.card.r] >= 5);
    if (safe) return [...legal].sort((a, b) => (isCounter(b) ? 1 : 0) - (isCounter(a) ? 1 : 0) || pw(a) - pw(b)).map(act);
  }
  const winners = asc.filter((c) => win([...v.trick, { p: me, card: c }]).p === me);
  if (winners.length) return [winners[0], ...asc].map(act);
  return [...legal].sort((a, b) => (isCounter(a) ? 1 : 0) - (isCounter(b) ? 1 : 0) || pw(a) - pw(b)).map(act);
}
module.exports = { pinochle: { choose } };
