'use strict';
// Claude for Lowball. Draws by keeping its lowest different cards (and the joker) and throwing pairs and
// high cards, up to three. Easy bets loosely and calls a lot. Medium bets an 8-low or better, calls with
// a 9-low and folds trash to a bet. Hard also considers how many cards each opponent drew, bets more
// in position, and bluffs a little when everyone else drew several cards.
const { key } = require('../games/cards/lowball');
const low = (c) => (c.joker ? 0 : c.r === 14 ? 1 : c.r);
function choose(v, me, level) {
  if (v.phase === 'draw') {
    const seen = new Set(); const keep = [];
    for (const c of [...v.hand].sort((a, b) => low(a) - low(b))) { if (!seen.has(low(c)) && (low(c) <= (level === 'easy' ? 10 : 8) || keep.length < 2)) { keep.push(c); seen.add(low(c)); } }
    let toss = v.hand.filter((c) => !keep.includes(c));
    if (toss.length > 3) toss = toss.sort((a, b) => low(b) - low(a)).slice(0, 3);
    return [{ type: 'draw', cardIds: toss.map((c) => c.id) }, { type: 'draw', cardIds: [] }];
  }
  const k = v.key; const pair = k[0] > 0; const top = pair ? 20 : k[1];
  const others = v.players.filter((q) => q !== me && v.inHand[q] && !v.folded[q]);
  const othersDrewMany = v.street === 2 && others.every((q) => typeof v.drawn[q] === 'number' && v.drawn[q] >= 2);
  let strength = pair ? 0.1 : top <= 6 ? 0.95 : top === 7 ? 0.85 : top === 8 ? 0.7 : top === 9 ? 0.55 : top === 10 ? 0.4 : top <= 12 ? 0.25 : 0.15;
  if (v.street === 0) strength = Math.min(1, strength + 0.15);
  if (level === 'hard' && othersDrewMany) strength += 0.15;
  if (level === 'easy') strength = strength * 0.6 + Math.random() * 0.4;
  const owe = v.owe; const pot = v.pot;
  const size = strength > 0.85 ? 100 : strength > 0.7 ? 50 : 25;
  const passive = owe > 0 ? { type: 'call' } : { type: 'check' };
  const fold = owe > 0 ? { type: 'fold' } : { type: 'check' };
  const out = [];
  if (strength >= (level === 'medium' ? 0.7 : 0.65) || (level === 'hard' && othersDrewMany && Math.random() < 0.3)) out.push(owe > 0 ? { type: 'raise', amount: size } : { type: 'bet', amount: size });
  const callOk = owe === 0 || strength >= (level === 'easy' ? 0.3 : 0.5) || owe / (pot + owe) < (level === 'hard' ? strength * 0.8 : 0.15);
  out.push(callOk ? passive : fold, passive, { type: 'fold' });
  return out;
}
module.exports = { lowball: { choose } };
