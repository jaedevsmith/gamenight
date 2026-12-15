'use strict';
// Claude for Dou Dizhu. Lists the plays its hand can make (singles, pairs, triples with kickers,
// straights, pair runs, simple airplanes, bombs, rocket). Easy plays at random. Medium plays the
// lowest thing that works and bids on a strong hand. Hard also keeps combinations together, saves bombs,
// lets its fellow peasant's winning play ride, and goes all out when someone is nearly out.
const { classify, beats } = require('../games/cards/dou-dizhu');
function plays(hand) {
  const byV = {}; for (const c of hand) (byV[c.v] = byV[c.v] || []).push(c);
  const vs = Object.keys(byV).map(Number).sort((a, b) => a - b);
  const out = []; const add = (cs) => { const k = classify(cs); if (k) out.push({ cards: cs, combo: k }); };
  const singles = vs.map((v) => byV[v][0]);
  for (const v of vs) { const g = byV[v]; add([g[0]]); if (g.length >= 2) add(g.slice(0, 2)); if (g.length >= 3) add(g.slice(0, 3)); if (g.length === 4) add(g); }
  if (byV[13] && byV[14]) add([byV[13][0], byV[14][0]]);
  // Triples with the lowest kicker.
  for (const v of vs.filter((x) => byV[x].length >= 3)) {
    const t = byV[v].slice(0, 3);
    const k1 = vs.find((x) => x !== v && byV[x].length === 1) ?? vs.find((x) => x !== v);
    if (k1 !== undefined) add([...t, byV[k1][0]]);
    const k2 = vs.find((x) => x !== v && byV[x].length === 2) ?? vs.find((x) => x !== v && byV[x].length >= 2);
    if (k2 !== undefined) add([...t, ...byV[k2].slice(0, 2)]);
  }
  // Straights and pair runs.
  for (let i = 0; i < vs.length; i++) {
    const run = []; const prun = [];
    for (let j = i; j < vs.length && vs[j] <= 11 && (j === i || vs[j] === vs[j - 1] + 1); j++) {
      run.push(byV[vs[j]][0]); if (run.length >= 5) add(run.slice());
      if (byV[vs[j]].length >= 2 && prun !== null) { prun.push(...byV[vs[j]].slice(0, 2)); if (prun.length >= 6) add(prun.slice()); }
    }
  }
  // Airplanes of two triples, bare or with two singles.
  const trips = vs.filter((v) => byV[v].length >= 3 && v <= 11);
  for (let i = 0; i + 1 < trips.length; i++) if (trips[i + 1] === trips[i] + 1) {
    const base = [...byV[trips[i]].slice(0, 3), ...byV[trips[i + 1]].slice(0, 3)]; add(base);
    const kick = singles.filter((c) => c.v !== trips[i] && c.v !== trips[i + 1]).slice(0, 2); if (kick.length === 2) add([...base, ...kick]);
  }
  return out;
}
const isBomb = (p) => p.combo.kind === 'bomb' || p.combo.kind === 'rocket';
function choose(v, me, level) {
  if (v.phase === 'bid') {
    const h = v.hand; const big = h.filter((c) => c.v >= 12).length + h.filter((c) => c.v >= 13).length;
    const byV = {}; for (const c of h) byV[c.v] = (byV[c.v] || 0) + 1; const bombs = Object.values(byV).filter((x) => x === 4).length;
    const strength = big + bombs * 2 + (byV[13] && byV[14] ? 2 : 0);
    const want = level === 'easy' ? Math.floor(Math.random() * 4) : strength >= 6 ? 3 : strength >= 4 ? 2 : strength >= 3 ? 1 : 0;
    const top = v.high ? v.high.bid : 0;
    return want > top ? [{ type: 'bid', bid: want }, { type: 'pass' }] : [{ type: 'pass' }];
  }
  let ps = plays(v.hand);
  if (v.trick) ps = ps.filter((p) => beats(p.combo, v.trick.combo));
  const act = (p) => ({ type: 'play', cardIds: p.cards.map((c) => c.id) });
  const pass = v.trick ? [{ type: 'pass' }] : [];
  if (!ps.length) return pass;
  if (level === 'easy') return [...ps.sort(() => Math.random() - 0.5).map(act), ...pass];
  const amLL = v.landlord === me;
  const ally = amLL ? null : v.players.find((q) => q !== me && q !== v.landlord);
  const enemies = amLL ? v.players.filter((q) => q !== me) : [v.landlord];
  const danger = enemies.some((q) => v.handCounts[q] <= 2);
  const cost = (p) => p.combo.main * 2 + (isBomb(p) ? 60 : 0) - (v.trick ? 0 : p.cards.length * 3);
  let order = [...ps].sort((a, b) => cost(a) - cost(b));
  if (v.trick) {
    if (level === 'hard' && ally && v.trick.by === ally && !danger) return [...pass, ...order.map(act)];
    if (danger && level === 'hard') order = [...ps].sort((a, b) => b.combo.main - a.combo.main + (isBomb(a) ? -100 : 0) - (isBomb(b) ? -100 : 0));
    else if (level === 'hard' && v.hand.length > 6) { const cheap = order.filter((p) => !isBomb(p) && p.combo.main < 12); if (!cheap.length) return [...pass, ...order.map(act)]; order = cheap; }
  } else if (level === 'hard') order = order.filter((p) => !isBomb(p) || v.hand.length === p.cards.length).concat(order.filter((p) => isBomb(p)));
  return [...order.map(act), ...pass];
}
module.exports = { 'dou-dizhu': { choose } };
