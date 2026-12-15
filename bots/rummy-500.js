'use strict';
// Claude for Rummy 500. Easy draws from the stock unless the top discard makes a meld, lays down the
// melds it holds and usually throws its least useful card, a random one 40% of the time (a table of
// Easy players that threw at random sank further below zero every hand and never reached the target).
// Medium melds and lays off whatever it can and keeps pairs and near-runs.
// Hard also digs deeper into the discard pile when the bottom card is worth it, and won't throw cards
// that fit melds on the table.
const R = require('../games/cards/rummy-500');

function meldsIn(cards) {
  const out = [];
  const byRank = {};
  for (const c of cards) (byRank[c.r] = byRank[c.r] || []).push(c);
  for (const g of Object.values(byRank)) if (g.length >= 3) out.push(g.slice(0, 4));
  for (const s of ['S', 'H', 'C', 'D']) {
    const suit = cards.filter((c) => c.s === s);
    for (const aceLow of [false, true]) {
      const key = (c) => (c.r === 14 && aceLow ? 1 : c.r);
      const sorted = [...suit].sort((a, b) => key(a) - key(b));
      let run = [];
      for (const c of sorted) {
        if (run.length && key(c) === key(run[run.length - 1]) + 1) run.push(c);
        else { if (run.length >= 3) out.push(run); run = [c]; }
      }
      if (run.length >= 3) out.push(run);
    }
  }
  return out.sort((a, b) => b.length - a.length);
}
const fits = (c, melds) => melds.some((m) => R.isMeld([...m.cards, c]));
// How useful a card is to keep: pairs and near-runs.
function keepScore(c, hand) {
  let k = 0;
  for (const o of hand) {
    if (o === c) continue;
    if (o.r === c.r) k += 2;
    if (o.s === c.s && Math.abs(o.r - c.r) <= 2) k += Math.abs(o.r - c.r) === 1 ? 2 : 1;
  }
  return k;
}

function choose(v, me, level) {
  const hand = v.hand;
  if (v.phase === 'draw') {
    const top = v.discard.length - 1;
    if (level === 'easy') {
      const t = v.discard[top];
      return t && (meldsIn([...hand, t]).some((m) => m.includes(t)) || fits(t, v.melds)) ? [{ type: 'draw', from: 'discard', index: top }, { type: 'draw', from: 'stock' }] : [{ type: 'draw', from: 'stock' }];
    }
    const depth = level === 'hard' ? Math.min(v.discard.length, 8) : 1;
    let best = null;
    for (let i = top; i > top - depth && i >= 0; i--) {
      const got = v.discard.slice(i); const bottom = got[0];
      const after = [...hand, ...got];
      const usable = meldsIn(after).some((m) => m.includes(bottom)) || fits(bottom, v.melds);
      if (!usable) continue;
      const gain = meldsIn(after).filter((m) => m.some((c) => got.includes(c))).reduce((a, m) => a + m.reduce((x, c) => x + R.val(c), 0), 0) - (got.length - 1) * (v.stockCount < 10 ? 6 : 2);
      if (!best || gain > best.gain) best = { i, gain };
    }
    return best && best.gain > 0 ? [{ type: 'draw', from: 'discard', index: best.i }, { type: 'draw', from: 'stock' }] : [{ type: 'draw', from: 'stock' }];
  }
  const out = [];
  const melds = meldsIn(hand);
  if (v.mustUse !== null) {
    for (const m of melds) if (m.some((c) => c.id === v.mustUse)) out.push({ type: 'meld', cardIds: m.map((c) => c.id) });
    v.melds.forEach((m, i) => out.push({ type: 'layoff', cardId: v.mustUse, meld: i }));
    // Try three-card slices containing it.
    for (const m of melds) for (let k = 0; k + 3 <= m.length; k++) { const sl = m.slice(k, k + 3); if (sl.some((c) => c.id === v.mustUse)) out.push({ type: 'meld', cardIds: sl.map((c) => c.id) }); }
  }
  for (const m of melds) out.push({ type: 'meld', cardIds: m.map((c) => c.id) });
  // Easy lays off onto the table only half the time.
  if (level !== 'easy' || Math.random() < 0.5) {
    for (const c of hand) v.melds.forEach((m, i) => { if (R.isMeld([...m.cards, c])) out.push({ type: 'layoff', cardId: c.id, meld: i }); });
  }
  // Discard.
  let order = hand.filter((c) => c.id !== v.took);
  if (level === 'easy' && Math.random() < 0.4) order = order.map((c) => [Math.random(), c]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  else {
    const nextFits = (c) => (level === 'hard' && fits(c, v.melds) ? 30 : 0);
    order.sort((a, b) => (keepScore(a, hand) * 6 + nextFits(a) - R.val(a)) - (keepScore(b, hand) * 6 + nextFits(b) - R.val(b)));
  }
  out.push(...order.map((c) => ({ type: 'discard', cardId: c.id })), ...hand.map((c) => ({ type: 'discard', cardId: c.id })));
  return out;
}
module.exports = { 'rummy-500': { choose } };
