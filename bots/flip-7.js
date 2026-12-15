'use strict';
// Claude for Flip 7. Works out its chance of busting from the numbers it can see (everything in rows
// and the discard pile). Easy hits until it has a few cards. Medium stays once it has a decent row or
// the bust chance gets high. Hard compares what one more card is worth against what it stands to lose,
// freezes whoever's ahead, and aims Flip Three at the fullest rows.
function bustChance(v, me) {
  const mine = v.rows[me].nums.map((c) => c.n);
  if (v.rows[me].spare) return 0;
  const seen = {}; for (const n of v.seenNums) seen[n] = (seen[n] || 0) + 1;
  let bad = 0; for (const n of mine) bad += Math.max(0, (n === 0 ? 1 : n) - (seen[n] || 0));
  return Math.min(1, bad / Math.max(1, v.deckCount));
}
function choose(v, me, level) {
  if (v.pending) {
    const opts = v.pending.options; const k = v.pending.card.k;
    const others = opts.filter((p) => p !== me);
    const byLive = (arr) => [...arr].sort((a, b) => v.live[b] - v.live[a]);
    let order;
    if (level === 'easy') order = opts.map((p) => [Math.random(), p]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    else if (k === 'freeze') order = level === 'hard' && opts.includes(me) && bustChance(v, me) > 0.3 && v.live[me] >= 15 ? [me, ...byLive(others)] : [...byLive(others), me];
    else if (k === 'three') order = [...[...others].sort((a, b) => v.rows[b].nums.length - v.rows[a].nums.length), me];
    else order = [...opts].sort((a, b) => v.scores[a] - v.scores[b]);
    return order.filter((p) => opts.includes(p)).map((p) => ({ type: 'target', player: p }));
  }
  const n = v.rows[me].nums.length; const pb = bustChance(v, me); const cur = v.live[me];
  let hit;
  if (level === 'easy') hit = n < 3 || Math.random() < 0.4;
  else if (level === 'medium') hit = cur < 25 && pb < 0.3;
  else {
    const leader = Math.max(...v.players.filter((p) => p !== me).map((p) => v.scores[p]));
    const behind = leader - v.scores[me];
    const avg = 6.5 * (v.rows[me].x2 ? 2 : 1) + (n === 6 ? 15 : 0);
    hit = (1 - pb) * avg - pb * cur > 0 || (behind > 60 && pb < 0.45 && cur < 40) || n === 0;
  }
  return hit ? [{ type: 'hit' }, { type: 'stay' }] : [{ type: 'stay' }, { type: 'hit' }];
}
module.exports = { 'flip-7': { choose } };
