'use strict';
// Claude for Sichuan Mahjong. Gives up the suit it holds least of, throws its void suit first, keeps
// tiles that make pairs and runs, claims pungs and kongs, and always takes a win.
//   Hard: weighs every tile by how well it connects (pairs, neighbours, one-gap runs) and how many of it
//     are still live (seen in discards and melds). Medium: same idea, rougher. Easy: discards loosely.
const { suitOf, num, SUITS, countOf } = require('../games/sichuan-mahjong');
function choose(v, me, level) {
  if (!v.turn || (v.phase !== 'void' && v.turn !== me && !(v.claim && v.claim.mine.length))) return [];
  if (v.phase === 'void') {
    const c = Object.fromEntries(SUITS.map((s) => [s, v.hand.filter((t) => suitOf(t) === s).length]));
    const pick = level === 'easy' ? SUITS[Math.floor(Math.random() * 3)] : SUITS.slice().sort((a, b) => c[a] - c[b])[0];
    return [{ type: 'void', suit: pick }];
  }
  if (v.claim && v.claim.mine.length) {
    const o = v.claim.mine; if (o.includes('win')) return [{ type: 'win' }];
    const pairs = Object.values(countOf(v.hand)).filter((n) => n >= 2).length;
    if (o.includes('kong')) return [{ type: 'kong' }, { type: 'pass' }];
    if (o.includes('pung') && !(level === 'hard' && pairs >= 6) && !(level === 'easy' && Math.random() < 0.4)) return [{ type: 'pung' }, { type: 'pass' }];
    return [{ type: 'pass' }];
  }
  if (v.canWin) return [{ type: 'win' }];
  if (v.kongs.length && level !== 'easy') return [{ type: 'kong', tile: v.kongs[0] }];
  const voids = v.hand.filter((t) => suitOf(t) === v.void);
  if (voids.length) return [{ type: 'discard', tile: voids[0] }];
  if (level === 'easy' && Math.random() < 0.5) return [{ type: 'discard', tile: v.hand[Math.floor(Math.random() * v.hand.length)] }];
  const c = countOf(v.hand); const seen = {};
  for (const q of Object.values(v.seats)) { for (const t of q.discards) seen[t] = (seen[t] || 0) + 1; for (const m of q.melds) for (const t of m.tiles) if (t !== '??') seen[t] = (seen[t] || 0) + 1; }
  const live = (t) => Math.max(0, 4 - (c[t] || 0) - (seen[t] || 0));
  const valueOf = (t) => {
    const s = t[0]; const n = num(t); const k = (d) => c[`${s}${n + d}`] || 0;
    let val = (c[t] - 1) * 3.2 + (k(-1) + k(1)) * 1.8 + (k(-2) + k(2)) * 0.9;
    if (level === 'hard') { val += c[t] === 1 ? (live(`${s}${n - 1}`) + live(`${s}${n + 1}`)) * 0.12 : 0; if (c[t] === 2 && !live(t)) val -= 1.2; if (n === 1 || n === 9) val -= 0.2; }
    return val + (level === 'medium' ? Math.random() * 0.8 : 0);
  };
  const tile = [...new Set(v.hand)].sort((a, b) => valueOf(a) - valueOf(b))[0];
  return [{ type: 'discard', tile }];
}
module.exports = { 'sichuan-mahjong': { choose } };
