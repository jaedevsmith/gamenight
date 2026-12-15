'use strict';
// Claude for Tichu. Lists the plays its hand can make (with the Phoenix as a wild card) and plays like a
// climbing game: shed low combinations, keep bombs and the Dragon for when they matter, let its
// partner's winning play ride, and stop opponents who are nearly out. It passes its best card to its
// partner and low cards to the opponents, and calls Tichu (Hard: Grand Tichu too) on very strong hands.
// Easy plays at random and never calls.
const { readings, beats, cardPts } = require('../games/cards/tichu');
function candidates(hand) {
  const out = []; const ph = hand.find((c) => c.sp === 'phoenix');
  const norm = hand.filter((c) => !c.sp || c.sp === 'mahjong');
  const byR = {}; for (const c of norm) (byR[c.r] = byR[c.r] || []).push(c);
  for (const c of hand) out.push([c]);
  for (const g of Object.values(byR)) { if (g.length >= 2) out.push(g.slice(0, 2)); if (g.length >= 3) out.push(g.slice(0, 3)); if (g.length === 4) out.push(g); if (ph && g[0].r >= 2) { out.push([g[0], ph]); if (g.length >= 2) out.push([...g.slice(0, 2), ph]); } }
  const rs = Object.keys(byR).map(Number).sort((a, b) => a - b);
  // Full houses.
  for (const t of rs.filter((r) => byR[r].length >= 3)) for (const pr of rs.filter((r) => r !== t && byR[r].length >= 2)) out.push([...byR[t].slice(0, 3), ...byR[pr].slice(0, 2)]);
  // Steps.
  for (let i = 0; i < rs.length; i++) { const st = []; for (let j = i; j < rs.length && byR[rs[j]].length >= 2 && (j === i || rs[j] === rs[j - 1] + 1); j++) { st.push(...byR[rs[j]].slice(0, 2)); if (st.length >= 4) out.push(st.slice()); } }
  // Straights (one Phoenix gap allowed).
  for (let lo = 1; lo <= 10; lo++) {
    const pick = []; let used = false;
    for (let r = lo; r <= 14; r++) {
      const c = byR[r] ? byR[r][0] : null;
      if (c) pick.push(c); else if (ph && !used && r > 1) { pick.push(ph); used = true; } else break;
      if (pick.length >= 5) out.push(pick.slice());
    }
  }
  return out;
}
function choose(v, me, level) {
  const h = v.hand; const rand = Math.random;
  const strong = h.filter((c) => c.sp === 'dragon' || c.sp === 'phoenix' || c.r === 14).length;
  if (v.phase === 'grand') return level === 'hard' && strong >= 4 ? [{ type: 'grand' }] : [{ type: 'nogrand' }];
  if (v.phase === 'pass') {
    const val = (c) => (c.sp === 'dragon' ? 20 : c.sp === 'phoenix' ? 19 : c.sp === 'mahjong' ? 0.5 : c.sp === 'dog' ? (level === 'hard' ? -1 : 0.4) : c.r);
    const asc = [...h].sort((a, b) => val(a) - val(b));
    const left = asc[0]; const right = asc[1]; const partner = level === 'easy' ? asc[2] : asc[asc.length - 1];
    return [{ type: 'pass-cards', cardIds: [left.id, partner.id, right.id] }];
  }
  if (v.phase === 'dragon') { const opps = v.teams.find((t) => !t.includes(me)).filter((q) => !v.out.includes(q)); const all = v.teams.find((t) => !t.includes(me)); const to = (opps.length ? opps : all).sort((a, b) => v.handCounts[b] - v.handCounts[a])[0]; return [{ type: 'give', to }]; }
  const pre = [];
  if (v.canTichu && level !== 'easy' && h.length === 14 && strong >= (level === 'hard' ? 4 : 5) && !v.calls[v.partner]) pre.push({ type: 'tichu' });
  const cur = v.trick && v.trick.combo;
  let plays = candidates(h).map((cs) => ({ cs, k: readings(cs, cur).filter((k) => !cur || beats(k, cur)).sort((a, b) => b.main - a.main)[0] })).filter((x) => x.k);
  if (v.mustWish) plays = plays.filter((x) => x.cs.some((c) => c.r === v.wish) || x.k.bomb);
  const wish = (cs) => (cs.some((c) => c.sp === 'mahjong') ? (level === 'easy' ? 2 + Math.floor(rand() * 13) : [14, 13, 12, 11, 10].find((r) => !h.some((c) => c.r === r)) || 0) : undefined);
  const act = (x) => ({ type: 'play', cardIds: x.cs.map((c) => c.id), wish: wish(x.cs) });
  const pass = cur && !v.mustWish ? [{ type: 'pass' }] : [];
  if (!plays.length) return [...pre, ...pass, { type: 'pass' }];
  if (level === 'easy') return [...pre, ...plays.sort(() => rand() - 0.5).map(act), ...pass];
  const isBomb = (x) => x.k.bomb; const special = (x) => x.cs.some((c) => c.sp === 'dragon' || c.sp === 'phoenix');
  const opps = v.teams.find((t) => !t.includes(me));
  const danger = opps.some((q) => !v.out.includes(q) && v.handCounts[q] <= 2);
  const cost = (x) => x.k.main * 2 + (isBomb(x) ? 80 : 0) + (special(x) ? 25 : 0) - (cur ? 0 : x.cs.length * 4) + x.cs.reduce((a, c) => a + Math.max(0, cardPts(c)) * 0.1, 0);
  let order = [...plays].sort((a, b) => cost(a) - cost(b));
  if (cur) {
    if (v.trick.by === v.partner && !danger) return [...pre, ...pass, ...order.map(act)];
    if (!danger && level === 'hard' && h.length > 5) { const cheap = order.filter((x) => !isBomb(x) && !special(x) && x.k.main <= 13); if (!cheap.length) return [...pre, ...pass, ...order.map(act)]; order = cheap; }
    if (danger) order = [...plays].sort((a, b) => b.k.main - a.k.main);
  } else {
    // Lead: the Dog if partner has more chance, else shed the cheapest multi-card play.
    const dog = plays.find((x) => x.k.kind === 'dog'); if (dog && level === 'hard' && v.handCounts[v.partner] > 0 && v.handCounts[v.partner] < h.length && !v.out.includes(v.partner)) order = [dog, ...order.filter((x) => x !== dog)];
    else order = order.filter((x) => x.k.kind !== 'dog').concat(order.filter((x) => x.k.kind === 'dog'));
  }
  return [...pre, ...order.map(act), ...pass];
}
module.exports = { tichu: { choose } };
