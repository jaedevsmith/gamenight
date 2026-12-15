'use strict';
// Claude for King of Tokyo. Easy keeps dice at random and leaves Tokyo on a whim. Medium keeps claws when
// it's outside Tokyo against a weak occupant, hearts when it's hurt, sets of 3s and 2s, and energy; it
// leaves Tokyo at 5 health or less and buys star cards when it can. Hard also plays for stars when close
// to 20, keeps buying keeper cards later into the game, and sweeps the shop when nothing's worth buying.
// (Hard and Medium come out about even against each other; the dice decide a lot.)
function choose(v, me, level) {
  const m = v.mon[me]; const rand = Math.random;
  if (v.phase === 'yield') {
    const leave = level === 'easy' ? rand() < 0.5 : m.hp <= (level === 'hard' ? 6 : 5);
    return leave ? [{ type: 'yield' }, { type: 'stay' }] : [{ type: 'stay' }, { type: 'yield' }];
  }
  if (v.phase === 'roll') {
    if (!v.rolls) return [{ type: 'roll' }];
    const inTokyo = v.tokyo === me; const d = v.dice;
    const cnt = (f) => d.filter((x) => x === f).length;
    const keep = [];
    d.forEach((f, i) => {
      let k = false;
      if (level === 'easy') k = rand() < 0.4;
      else {
        if (f === 'energy') k = true;
        if (f === 'heart' && !inTokyo && m.hp <= (level === 'hard' ? 7 : 6)) k = true;
        if (f === 'claw') k = inTokyo || (v.tokyo && v.mon[v.tokyo].hp <= 6) || !v.tokyo;
        if (['1', '2', '3'].includes(f)) { const c = cnt(f); k = c >= 3 || (c >= 2 && (f === '3' || f === '2' || (level === 'hard' && m.vp >= 14))); }
      }
      if (k) keep.push(i);
    });
    if (keep.length === d.length) return [{ type: 'resolve' }];
    return [{ type: 'roll', keep }, { type: 'resolve' }];
  }
  if (v.phase === 'buy') {
    const out = [];
    const cards = v.shop.map((c, i) => ({ ...c, i })).filter((c) => c.cost <= m.en);
    const want = cards.filter((c) => {
      if (level === 'easy') return rand() < 0.5;
      if (['apartment', 'train', 'skyscraper'].includes(c.id)) return true;
      if (c.id === 'heal') return m.hp <= 6 && v.tokyo !== me;
      if (c.id === 'fire') return true;
      if (c.id === 'energize') return true;
      return c.keep && (level === 'hard' ? m.vp < 15 : m.vp < 10);
    }).sort((a, b) => (b.keep ? 1 : 0) - (a.keep ? 1 : 0) || b.cost - a.cost);
    for (const c of want) out.push({ type: 'buy', slot: c.i });
    if (level === 'hard' && !want.length && m.en >= 6 && !v.shop.some((c) => c.keep)) out.push({ type: 'sweep' });
    out.push({ type: 'end' });
    return out;
  }
  return [{ type: 'end' }];
}
module.exports = { 'king-of-tokyo': { choose } };
