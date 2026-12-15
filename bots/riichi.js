'use strict';
// Claude for Riichi Mahjong. Plays mostly closed: throws lone honors and terminals early, keeps pairs and
// connected tiles, pons only value honors (dragons and its winds) so it always has a yaku, and wins
// whenever it can. Medium and hard declare riichi when ready (hard picks the discard with the most waits);
// easy rarely riichis and sometimes calls chi, which can leave it without a yaku.
const { countOf, honor, num, shapes, KINDS } = require('../games/riichi-mahjong');
function choose(v, me, level) {
  if (v.phase === 'next') return v.ready && !v.ready.includes(me) ? [{ type: 'ready' }] : [];
  if (!v.turn || (v.turn !== me && !(v.claim && v.claim.mine.length))) return [];
  const seatWind = `z${['East', 'South', 'West', 'North'].indexOf(v.seats[me].wind) + 1}`;
  const valueHonor = (t) => ['z5', 'z6', 'z7', 'z1', seatWind].includes(t);
  if (v.claim && v.claim.mine.length) {
    const o = v.claim.mine; if (o.some((x) => x.type === 'ron')) return [{ type: 'ron' }];
    if (o.some((x) => x.type === 'pon') && valueHonor(v.claim.tile)) return [{ type: 'pon' }, { type: 'pass' }];
    const chi = o.find((x) => x.type === 'chi'); if (chi && level === 'easy' && Math.random() < 0.3) return [chi, { type: 'pass' }];
    return [{ type: 'pass' }];
  }
  if (v.canTsumo) return [{ type: 'tsumo' }];
  if (v.riichi) return [{ type: 'discard', tile: v.drawn || v.hand[v.hand.length - 1] }];
  if (v.riichiOk.length && level !== 'easy' || (v.riichiOk.length && Math.random() < 0.2)) {
    const melds = []; const waitsAfter = (t) => { const rest = v.hand.slice(); rest.splice(rest.indexOf(t), 1); return KINDS.filter((k) => shapes([...rest, k], melds).length).length; };
    const t = level === 'hard' ? v.riichiOk.slice().sort((a, b) => waitsAfter(b) - waitsAfter(a))[0] : v.riichiOk[0];
    return [{ type: 'discard', tile: t, riichi: true }, { type: 'discard', tile: t }];
  }
  if (v.kans.length && level === 'hard') return [{ type: 'kan', tile: v.kans[0] }, { type: 'discard', tile: v.hand[0] }];
  const c = countOf(v.hand); const seen = {};
  for (const q of Object.values(v.seats)) for (const t of q.discards) seen[t] = (seen[t] || 0) + 1;
  const valueOf = (t) => {
    if (honor(t)) return (c[t] - 1) * 3.5 + (valueHonor(t) ? 0.8 : 0) - (seen[t] || 0) * 0.6 - 0.5;
    const s = t[0]; const n = num(t); const k = (d) => c[`${s}${n + d}`] || 0;
    let val = (c[t] - 1) * 3 + (k(-1) + k(1)) * 1.8 + (k(-2) + k(2)) * 0.9 + (n === 1 || n === 9 ? -0.5 : n >= 3 && n <= 7 ? 0.3 : 0);
    if (level === 'hard') { const dora = v.dora.some((d) => d === t); if (dora) val += 1.5; }
    return val + (level === 'medium' ? Math.random() * 0.8 : level === 'easy' ? Math.random() * 3 : 0);
  };
  const tile = [...new Set(v.hand)].sort((a, b) => valueOf(a) - valueOf(b))[0];
  return [{ type: 'discard', tile }];
}
module.exports = { 'riichi-mahjong': { choose } };
