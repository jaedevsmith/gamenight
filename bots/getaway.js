'use strict';
// Claude for Getaway. Easy plays a random legal card. Medium ducks under the high card when following,
// dumps its highest card when it can't follow, and leads low. Hard also leads from long suits (others
// are more likely to be out of short ones), and when it's going to be high anyway it plays its top card.
function choose(v, me, level) {
  const legal = v.hand.filter((c) => v.legal.includes(c.id));
  const act = (c) => ({ type: 'play', cardId: c.id });
  if (level === 'easy') return legal.map((c) => [Math.random(), c]).sort((a, b) => a[0] - b[0]).map((x) => act(x[1]));
  const by = (f) => [...legal].sort(f).map(act);
  if (!v.trick.length) {
    if (level !== 'hard') return by((a, b) => a.r - b.r);
    const len = (s) => v.hand.filter((c) => c.s === s).length;
    return by((a, b) => len(b.s) - len(a.s) || a.r - b.r);
  }
  const led = v.trick[0].card.s;
  if (legal[0].s !== led) return by((a, b) => b.r - a.r); // can't follow: throw the biggest
  const high = Math.max(...v.trick.filter((t) => t.card.s === led).map((t) => t.card.r));
  const under = legal.filter((c) => c.r < high).sort((a, b) => b.r - a.r);
  if (under.length) return [...under.map(act), ...by((a, b) => a.r - b.r)];
  return level === 'hard' ? by((a, b) => b.r - a.r) : by((a, b) => a.r - b.r);
}
module.exports = { getaway: { choose } };
