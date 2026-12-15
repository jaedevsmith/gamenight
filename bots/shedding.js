'use strict';
// Claude for Switch and Dirty Sevens. Easy plays a random card that fits. Medium keeps its wilds for
// when it's stuck and throws high cards first. Hard also passes penalties on whenever it can, saves
// skips and penalty cards for a player who's nearly out, and names the suit it holds most of.
const SUITS = ['S', 'H', 'C', 'D'];
function choose(v, me, level) {
  const hand = v.hand; const ok = hand.filter((c) => v.playable.includes(c.id));
  const bestSuit = SUITS.map((s) => [s, hand.filter((c) => c.s === s && c.r !== v.wild).length]).sort((a, b) => b[1] - a[1])[0][0];
  const act = (c) => ({ type: 'play', cardId: c.id, suit: level === 'easy' ? SUITS[Math.floor(Math.random() * 4)] : bestSuit });
  const after = v.phase === 'again' || v.drawn !== null ? [{ type: 'pass' }] : [{ type: 'draw' }];
  if (level === 'easy') return [...ok.map((c) => [Math.random(), c]).sort((a, b) => a[0] - b[0]).map((x) => act(x[1])), ...after];
  const next = v.players[(v.players.indexOf(me) + v.dir + v.players.length) % v.players.length];
  const danger = (v.handCounts[next] || 9) <= 2;
  const score = (c) => {
    let k = c.r > 10 ? 10 : c.r;
    if (c.r === v.wild) k -= hand.length > 2 ? 30 : -5;
    if (v.type === 'switch' ? c.r === 2 || c.r === 8 : c.r === 7 || c.r === 14) k += level === 'hard' && danger ? 25 : level === 'hard' ? -6 : 0;
    k += hand.filter((o) => o !== c && o.s === c.s).length; // keep suits we can follow later
    return k;
  };
  return [...ok.sort((a, b) => score(b) - score(a)).map(act), ...after];
}
module.exports = { switch: { choose }, 'dirty-sevens': { choose } };
