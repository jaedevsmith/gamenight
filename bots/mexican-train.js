'use strict';
// Mexican Train bot: plays heavy tiles first, likes doubles it can cover, keeps its own train
// closed, and draws when nothing fits.
// Longest string of tiles from the hand that can be laid end to end starting from `end`.
// Ties go to more pips (getting rid of heavy tiles). Returns the tiles in order.
function longestChain(hand, end, budget = { n: 20000 }) {
  let best = [];
  let bestPips = 0;
  const used = new Set();
  const path = [];
  const go = (e, pips) => {
    if (--budget.n < 0) return;
    if (path.length > best.length || (path.length === best.length && pips > bestPips)) { best = [...path]; bestPips = pips; }
    for (const t of hand) {
      if (used.has(t.id) || (t.a !== e && t.b !== e)) continue;
      used.add(t.id);
      path.push(t);
      go(t.a === e ? t.b : t.a, pips + t.a + t.b);
      path.pop();
      used.delete(t.id);
    }
  };
  go(end, 0);
  return best;
}

function choose(v, me, level = 'hard') {
  // First-turn train (house rule): medium and hard lay the longest train they can find on their own train.
  if ((v.chaining || v.mayChain) && level !== 'easy') {
    const tr = v.trains[me].tiles;
    const end = tr.length ? tr[tr.length - 1].out : v.engine;
    const chain = longestChain(v.hand, end);
    if (chain.length && (v.chaining || chain.length >= 2)) return [{ type: 'play', tileId: chain[0].id, train: me }, { type: 'done' }, ...v.legal.map((m) => ({ type: 'play', tileId: m.tileId, train: m.train })), { type: 'draw' }];
    if (v.chaining) return [{ type: 'done' }];
  }
  if (v.chaining) return [...v.legal.map((m) => ({ type: 'play', tileId: m.tileId, train: m.train })), { type: 'done' }];
  // Easy: any tile that fits, wherever it fits first.
  if (level === 'easy') return [...v.legal.map((m) => ({ type: 'play', tileId: m.tileId, train: m.train })).sort(() => Math.random() - 0.5), { type: 'draw' }];
  const byId = new Map(v.hand.map((t) => [t.id, t]));
  const endOf = (key) => {
    const tiles = v.trains[key].tiles;
    return tiles.length ? tiles[tiles.length - 1].out : v.engine;
  };
  const scored = v.legal.map((m) => {
    const t = byId.get(m.tileId);
    const end = endOf(m.train);
    const out = t.a === end ? t.b : t.a;
    let s = t.a + t.b;
    if (t.a === t.b && level === 'hard') s += v.hand.some((x) => x !== t && (x.a === out || x.b === out)) ? 20 : -30; // a double you can't cover costs you
    if (m.train === me) s += v.trains[me].open ? 15 : 6; // closes your train again
    else if (m.train === v.mex) s += 3;
    // Leave yourself a follow-up on the end you create.
    if (level === 'hard' && v.hand.some((x) => x !== t && (x.a === out || x.b === out))) s += 4;
    return { m, s };
  });
  scored.sort((a, b) => b.s - a.s);
  return [...scored.map(({ m }) => ({ type: 'play', tileId: m.tileId, train: m.train })), { type: 'draw' }];
}

module.exports = { choose };
