'use strict';
// Claude for Idiot. At the start it puts its best cards (aces, kings, 2s, 10s) face up. Easy plays a
// random card that goes. Medium plays its lowest cards that go, all copies at once, and keeps 2s and
// 10s for emergencies. Hard also burns a big pile when it can, plays high to stop a player who's nearly
// out, and picks up a small pile rather than waste a 10.
const power = (c) => (c.r === 2 ? 15 : c.r === 10 ? 16 : c.r);
function choose(v, me, level) {
  if (v.phase === 'swap') {
    if (level !== 'easy') {
      const worstUp = [...v.up[me]].sort((a, b) => power(a) - power(b))[0];
      const bestHand = [...v.hand].sort((a, b) => power(b) - power(a))[0];
      if (worstUp && bestHand && power(bestHand) > power(worstUp)) return [{ type: 'swap', handId: bestHand.id, upId: worstUp.id }, { type: 'ready' }];
    }
    return [{ type: 'ready' }];
  }
  if (v.source === 'down') {
    const n = v.downCounts[me];
    return Array.from({ length: n }, (_, i) => ({ type: 'blind', index: i }));
  }
  const pool = v.source === 'hand' ? v.hand : v.up[me];
  const ok = pool.filter((c) => v.playable.includes(c.id));
  const pick = v.pileCount ? [{ type: 'pickup' }] : [];
  const group = (c) => ({ type: 'play', cardIds: pool.filter((x) => x.r === c.r).map((x) => x.id) });
  if (!ok.length) return pick;
  if (level === 'easy') return [...ok.map((c) => [Math.random(), c]).sort((a, b) => a[0] - b[0]).map((x) => group(x[1])), ...pick];
  const ranks = [...new Set(ok.map((c) => c.r))];
  const nextLow = v.players.some((p) => p !== me && !v.out.includes(p) && v.handCounts[p] + (v.up[p] || []).length + v.downCounts[p] <= 3);
  let order = ranks.sort((a, b) => power({ r: a }) - power({ r: b }));
  // Now and then lead a different plain rank, so two players can't trade the same cards back and forth forever.
  const plainRanks = order.filter((r) => r !== 2 && r !== 10);
  if (plainRanks.length > 1 && Math.random() < 0.2) {
    const r = plainRanks[1 + Math.floor(Math.random() * (plainRanks.length - 1))];
    order = [r, ...order.filter((x) => x !== r)];
  }
  if (level === 'hard') {
    if (v.pileCount >= 6 && ranks.includes(10)) order = [10, ...order.filter((r) => r !== 10)];
    else if (nextLow) order = order.filter((r) => r !== 2 && r !== 10).reverse().concat(order.filter((r) => r === 2 || r === 10));
    const plain = order.filter((r) => r !== 2 && r !== 10);
    if (!plain.length && v.pileCount <= 2 && v.source === 'hand' && v.hand.length > 3) return [...pick, ...order.map((r) => group(ok.find((c) => c.r === r)))];
  }
  return [...order.map((r) => group(ok.find((c) => c.r === r))), ...pick];
}
module.exports = { idiot: { choose } };
