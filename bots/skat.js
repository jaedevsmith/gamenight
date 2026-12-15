'use strict';
// Claude for Skat. Rates its hand for each game (jacks, trump length, aces and tens, short suits), works
// out what that game would be worth with its matadors, and bids up to the best one it expects to win.
// Easy bids on a hunch and plays loosely. Medium and Hard bid on the ratings; Hard also picks up the skat
// to bury points, smears points onto its partner's winning tricks, and leads trumps as declarer.
const { BIDS, BASE, matadors, rank, eff, PTS } = require('../games/cards/skat');
function rate(hand, g) {
  const jacks = hand.filter((c) => c.r === 11).length;
  if (g === 'N') return hand.every((c) => c.r <= 10 || c.r === 11) && hand.filter((c) => c.r >= 12 && c.r !== 11).length === 0 && hand.filter((c) => c.r === 14 || c.r === 10).length <= 1 ? 10 : 0;
  const trumps = hand.filter((c) => eff(c, g) === 'T').length;
  const aces = hand.filter((c) => c.r === 14 && eff(c, g) !== 'T').length; const tens = hand.filter((c) => c.r === 10 && eff(c, g) !== 'T' && hand.some((x) => x.s === c.s && x.r === 14)).length;
  return g === 'G' ? jacks * 2 + aces * 1.5 + tens * 0.8 - (jacks < 2 ? 4 : 0) - 1 : jacks * 0.5 + trumps * 1.0 + aces + tens * 0.5;
}
function bestGame(hand) {
  const opts = ['C', 'S', 'H', 'D', 'G'].map((g) => ({ g, r: rate(hand, g), value: BASE[g] * (matadors(hand, g).n + 2) }));
  const good = opts.filter((o) => o.r >= 6.9);
  if (rate(hand, 'N') >= 10) good.push({ g: 'N', r: 10, value: 23 });
  return good.sort((a, b) => b.r - a.r || b.value - a.value)[0] || null;
}
function choose(v, me, level) {
  const h = v.hand;
  if (v.phase === 'bid') {
    const best = bestGame(h); let cap = best ? best.value : 0;
    if (level === 'easy') cap = Math.random() < 0.4 ? 18 + Math.floor(Math.random() * 12) : 0;
    if (v.stage === 3) return cap >= 18 ? [{ type: 'play18' }, { type: 'pass' }] : [{ type: 'pass' }, { type: 'play18' }];
    if (v.speaker === me) { const nb = v.nextBid; return nb && nb <= cap ? [{ type: 'bid', bid: nb }, { type: 'pass' }] : [{ type: 'pass' }]; }
    return v.bid <= cap ? [{ type: 'hold' }, { type: 'pass' }] : [{ type: 'pass' }, { type: 'hold' }];
  }
  if (v.phase === 'skat') {
    const best = bestGame(h); const strong = best && best.r >= 11 && level !== 'easy';
    return strong && level === 'hard' && best.g !== 'N' ? [{ type: 'hand' }, { type: 'pickup' }] : [{ type: 'pickup' }, { type: 'hand' }];
  }
  if (v.phase === 'discard') {
    const best = bestGame(h) || { g: 'G' };
    // Bury high points in short side suits; keep trumps.
    const side = h.filter((c) => eff(c, best.g) !== 'T').sort((a, b) => (h.filter((x) => x.s === a.s).length - h.filter((x) => x.s === b.s).length) || (PTS[b.r] || 0) - (PTS[a.r] || 0));
    const pick = (side.length >= 2 ? side : h).filter((c) => !(c.r === 14)).slice(0, 2);
    const two = pick.length === 2 ? pick : h.slice(0, 2);
    return [{ type: 'discard', cardIds: two.map((c) => c.id) }];
  }
  if (v.phase === 'game') {
    const order = ['C', 'S', 'H', 'D', 'G'].map((g) => ({ g, value: BASE[g] * (matadors(h, g).n + 1 + (v.playHand ? 1 : 0)), r: rate(h, g) })).filter((o) => o.value >= v.bid).sort((a, b) => b.r - a.r);
    const out = order.map((o) => ({ type: 'game', game: o.g }));
    if (rate(h, 'N') >= 10) out.unshift({ type: 'game', game: 'N' });
    out.push(...['G', 'C', 'S', 'H', 'D'].map((g) => ({ type: 'game', game: g })));
    return out;
  }
  const legal = h.filter((c) => v.legal.includes(c.id)); const act = (c) => ({ type: 'play', cardId: c.id });
  if (level === 'easy') return legal.sort(() => Math.random() - 0.5).map(act);
  const g = v.game; const amDecl = v.declarer === me; const partner = amDecl ? null : v.players.find((q) => q !== me && q !== v.declarer);
  const asc = [...legal].sort((a, b) => rank(a, g) - rank(b, g) + ((PTS[a.r] || 0) - (PTS[b.r] || 0)) * 0.1);
  if (g === 'N') {
    if (amDecl) { const t = v.trick; if (!t.length) return asc.map(act); const ledHigh = Math.max(...t.filter((x) => eff(x.card, g) === eff(t[0].card, g)).map((x) => rank(x.card, g))); const under = legal.filter((c) => rank(c, g) < ledHigh).sort((a, b) => rank(b, g) - rank(a, g)); return [...under, ...asc].map(act); }
    return [...legal].sort((a, b) => rank(b, g) - rank(a, g)).map(act);
  }
  const win = (tr) => { let b = tr[0]; for (const x of tr.slice(1)) { const e = eff(x.card, g); const be = eff(b.card, g); if ((e === be && rank(x.card, g) > rank(b.card, g)) || (e === 'T' && be !== 'T')) b = x; } return b; };
  if (!v.trick.length) {
    if (amDecl && level === 'hard') { const tr = legal.filter((c) => eff(c, g) === 'T').sort((a, b) => rank(b, g) - rank(a, g)); if (tr.length) return [...tr, ...asc].map(act); }
    const aces = legal.filter((c) => c.r === 14 && eff(c, g) !== 'T'); return [...aces, ...asc].map(act);
  }
  const cur = win(v.trick);
  if (partner && cur.p === partner && (v.trick.length === 2 || (level === 'hard' && rank(cur.card, g) >= 9))) return [...legal].sort((a, b) => (PTS[b.r] || 0) - (PTS[a.r] || 0) || rank(a, g) - rank(b, g)).map(act);
  const winners = asc.filter((c) => win([...v.trick, { p: me, card: c }]).p === me);
  if (winners.length) return [winners[0], ...asc].map(act);
  return [...legal].sort((a, b) => (PTS[a.r] || 0) - (PTS[b.r] || 0) || rank(a, g) - rank(b, g)).map(act);
}
module.exports = { skat: { choose } };
void BIDS;
