'use strict';
// Claude for Big Two and Thirteen. Lists every play its hand can make. Easy picks a random one that
// works. Medium plays the lowest that beats the table and leads its weakest cards. Hard also keeps its
// pairs and runs together, leads big combinations to shed cards, saves 2s and bombs for when they
// count, and goes all out when someone is down to one or two cards.
const { combos } = require('../games/cards/climbing');

function allPlays(type, hand) {
  const C = combos(type);
  const out = [];
  const byR = {}; for (const c of hand) (byR[c.r] = byR[c.r] || []).push(c);
  const add = (cs) => { const k = C.classify(cs); if (k) out.push({ cards: cs, combo: k }); };
  for (const c of hand) add([c]);
  for (const g of Object.values(byR)) {
    for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) { add([g[i], g[j]]); for (let k = j + 1; k < g.length; k++) add([g[i], g[j], g[k]]); }
    if (g.length === 4) add(g);
  }
  if (type === 'big-two') {
    const n = hand.length; const h = hand;
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) for (let d = c + 1; d < n; d++) for (let e = d + 1; e < n; e++) add([h[a], h[b], h[c], h[d], h[e]]);
  } else {
    const RV = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
    for (let i = 0; i < RV.length; i++) {
      const pick = []; const pairs = [];
      for (let j = i; j < RV.length && byR[RV[j]]; j++) {
        const g = byR[RV[j]].slice().sort((x, y) => C.key(x) - C.key(y));
        pick.push(g[g.length - 1]); if (pick.length >= 3) add(pick.slice());
        if (pairs !== null && g.length >= 2) { pairs.push(g[0], g[1]); if (pairs.length >= 6) add(pairs.slice()); }
      }
    }
  }
  return out;
}
const strength = (p) => p.combo.power + (p.combo.tier || 0) * 100 + (p.combo.kind === 'quad' || p.combo.kind === 'dseq' ? 200 : 0);

function choose(type) {
  return (v, me, level) => {
    let plays = allPlays(type, v.hand);
    const C = combos(type);
    if (v.mustLead !== null) plays = plays.filter((p) => p.cards.some((c) => c.id === v.mustLead));
    if (v.trick) plays = plays.filter((p) => C.beats(p.combo, v.trick.combo));
    const act = (p) => ({ type: 'play', cardIds: p.cards.map((c) => c.id) });
    const pass = v.trick ? [{ type: 'pass' }] : [];
    if (!plays.length) return pass;
    if (level === 'easy') return [...plays.map((p) => [Math.random(), p]).sort((a, b) => a[0] - b[0]).map((x) => act(x[1])), ...pass];
    const danger = Object.entries(v.handCounts).some(([p, n]) => p !== me && n <= 2);
    // How many cards a play would pull out of other combinations.
    const breaks = (p) => {
      if (level !== 'hard') return 0;
      const ids = new Set(p.cards.map((c) => c.id));
      return v.hand.filter((c) => !ids.has(c.id) && v.hand.some((o) => o !== c && o.r === c.r && ids.has(o.id))).length * 6;
    };
    let order;
    if (!v.trick) {
      // Lead: shed as many weak cards as possible.
      order = [...plays].sort((a, b) => (strength(a) - a.cards.length * 15 + breaks(a)) - (strength(b) - b.cards.length * 15 + breaks(b)));
      if (danger && level === 'hard') order = [...plays].sort((a, b) => b.cards.length - a.cards.length || strength(b) - strength(a));
    } else {
      order = [...plays].sort((a, b) => (strength(a) + breaks(a)) - (strength(b) + breaks(b)));
      if (danger && level === 'hard') order.reverse();
      else if (level === 'hard' && v.hand.length > 6) {
        // Don't burn a 2 or a bomb early on a low play.
        const cheap = order.filter((p) => !p.cards.some((c) => c.r === 2) && p.combo.kind !== 'quad' && p.combo.kind !== 'dseq');
        if (!cheap.length) return [...pass, ...order.map(act)];
        order = cheap;
      }
    }
    return [...order.map(act), ...pass];
  };
}
module.exports = { 'big-two': { choose: choose('big-two') }, thirteen: { choose: choose('thirteen') } };
