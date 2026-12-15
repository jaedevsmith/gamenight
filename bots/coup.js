'use strict';
// Claude for Coup. Easy picks actions it can afford at random and rarely challenges. Medium mostly tells
// the truth (claims roles it holds), bluffs Tax now and then, blocks when it holds the card, and
// challenges claims it knows are impossible. Hard also counts the cards it can see, bluffs more boldly
// when it's safe to, goes after the strongest player, and bluffs a Contessa when an assassination
// would knock it out.
const KEEP = ['Duke', 'Captain', 'Assassin', 'Contessa', 'Ambassador'];
function seen(v, me, role) {
  let n = v.mine.filter((c) => c.r === role).length;
  for (const q of v.players) if (q !== me) n += v.table[q].filter((c) => c.up && c.r === role).length;
  return n;
}
function choose(v, me, level) {
  const myRoles = v.mine.filter((c) => !c.up).map((c) => c.r);
  const has = (r) => myRoles.includes(r);
  const others = v.players.filter((q) => q !== me && v.alive[q]);
  const strength = (q) => v.table[q].filter((c) => !c.up).length * 10 + v.coins[q];
  const rand = Math.random;
  if (v.wait && v.wait.k === 'lose' && v.wait.p === me) {
    const hidden = v.mine.filter((c) => !c.up);
    const order = level === 'easy' ? hidden.sort(() => rand() - 0.5) : hidden.sort((a, b) => KEEP.indexOf(b.r) - KEEP.indexOf(a.r));
    return order.map((c) => ({ type: 'lose', cardId: c.id }));
  }
  if (v.wait && v.wait.k === 'exchange' && v.drawn) {
    const hidden = v.mine.filter((c) => !c.up); const pool = [...hidden, ...v.drawn];
    const sorted = level === 'easy' ? pool.sort(() => rand() - 0.5) : pool.sort((a, b) => KEEP.indexOf(a.r) - KEEP.indexOf(b.r));
    const keep = []; for (const c of sorted) if (keep.length < hidden.length && !(level !== 'easy' && keep.some((k) => k.r === c.r) && sorted.some((x) => !keep.includes(x) && x !== c && x.r !== c.r && !keep.some((k) => k.r === x.r)))) keep.push(c);
    for (const c of sorted) if (keep.length < hidden.length && !keep.includes(c)) keep.push(c);
    return [{ type: 'exchange', keep: keep.map((c) => c.id) }];
  }
  if (v.options.length) {
    const c = v.cur; const out = [];
    const claimRole = c.stage === 'block' ? c.block.as : { tax: 'Duke', assassinate: 'Assassin', steal: 'Captain', exchange: 'Ambassador' }[c.act];
    const impossible = claimRole && seen(v, me, claimRole) >= 3;
    const lives = myRoles.length;
    const targetedMe = c.target === me;
    // Block first when it's our neck.
    if (v.options.includes('block')) {
      const real = v.blockBy.find((r) => has(r));
      if (real) out.push({ type: 'block', as: real });
      else if (level === 'hard' && c.act === 'assassinate' && targetedMe && lives === 1 && seen(v, me, 'Contessa') < 3) out.push({ type: 'block', as: 'Contessa' });
      else if (level !== 'easy' && c.act === 'steal' && targetedMe && rand() < (level === 'hard' ? 0.35 : 0.15)) out.push({ type: 'block', as: 'Captain' });
      else if (c.act === 'aid' && level === 'hard' && rand() < 0.2 && seen(v, me, 'Duke') < 3) out.push({ type: 'block', as: 'Duke' });
    }
    if (v.options.includes('challenge')) {
      const odds = level === 'easy' ? 0.05 : level === 'medium' ? 0.08 : (targetedMe && c.act === 'assassinate' && lives === 1 ? 0.5 : 0.12) * (lives === 2 ? 1.3 : 0.7);
      if (impossible || rand() < odds) out.push({ type: 'challenge' });
    }
    out.push({ type: 'allow' });
    return out;
  }
  // Our turn.
  const coins = v.coins[me];
  const pickTarget = (pred = () => true) => { const ts = others.filter(pred); if (!ts.length) return null; return level === 'easy' ? ts[Math.floor(rand() * ts.length)] : ts.sort((a, b) => strength(b) - strength(a))[0]; };
  const acts = [];
  const add = (act, target) => acts.push({ type: 'act', act, target });
  if (coins >= 7) { add('coup', pickTarget()); if (coins >= 10) return acts; }
  if (level === 'easy') {
    const opts = ['income', 'aid', 'tax', 'steal', 'exchange'];
    if (coins >= 3) opts.push('assassinate');
    for (const o of opts.sort(() => rand() - 0.5)) add(o, ['steal', 'assassinate'].includes(o) ? pickTarget((q) => o !== 'steal' || v.coins[q] > 0) : undefined);
    return acts;
  }
  const bluff = level === 'hard' ? 0.3 : 0.15;
  if (has('Assassin') && coins >= 3) add('assassinate', pickTarget());
  if (has('Duke')) add('tax');
  if (has('Captain')) { const t = pickTarget((q) => v.coins[q] >= 2 && !(level === 'hard' && v.table[q].some((c) => c.up && c.r === 'Captain' && false))); if (t) add('steal', t); }
  if (!has('Duke') && rand() < bluff && seen(v, me, 'Duke') < 3) add('tax');
  if (has('Ambassador') && level === 'hard' && myRoles.every((r) => r === 'Ambassador' || r === 'Contessa')) add('exchange');
  if (level === 'hard' && coins >= 3 && rand() < 0.15 && seen(v, me, 'Assassin') < 3) add('assassinate', pickTarget());
  add('aid'); add('income');
  return acts.filter((x) => x.target !== null);
}
module.exports = { coup: { choose } };
