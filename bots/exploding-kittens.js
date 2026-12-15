'use strict';
// Claude for Exploding Kittens. Easy draws most turns and plays cards at random. Medium plays Skip or
// Attack when See the Future shows a kitten on top or the odds get bad, Nopes attacks and favors aimed
// at it, and hides defused kittens at random. Hard also peeks before deciding, steals with cat pairs
// from whoever holds the most, keeps a Nope for emergencies, and puts a defused kitten right on top
// when it's about to pass the turn on.
const VALUE = { defuse: 100, nope: 30, attack: 25, skip: 22, future: 15, favor: 10, shuffle: 12, cat: 3 };
function choose(v, me, level) {
  const hand = v.hand; const rand = Math.random;
  const one = (k) => hand.find((c) => c.k === k);
  if (v.wait && v.wait.k === 'defuse') {
    const n = v.deckCount;
    const depth = level === 'hard' ? 0 : level === 'medium' ? Math.floor(rand() * Math.min(n + 1, 4)) : Math.floor(rand() * (n + 1));
    return [{ type: 'insert', depth }];
  }
  if (v.wait && v.wait.k === 'favor') return [...hand].sort((a, b) => VALUE[a.k] - VALUE[b.k]).map((c) => ({ type: 'give', cardId: c.id }));
  if (v.wait && v.wait.k === 'nope') {
    const a = v.action; const aimedAtMe = a.target === me || (a.k === 'attack' && v.players[(v.players.indexOf(a.by) + 1) % v.players.length] === me);
    const mineChain = a.lastBy !== me && (a.by === me) === (a.nopes % 2 === 1);
    const want = level === 'easy' ? rand() < 0.15 : mineChain || (aimedAtMe && a.nopes % 2 === 0 && (a.k === 'attack' || a.k === 'favor' || a.k === 'cat') && (level === 'hard' || rand() < 0.6));
    return v.canNope && want ? [{ type: 'nope' }, { type: 'allow' }] : [{ type: 'allow' }];
  }
  // Our turn.
  const risk = v.kittensLeft / Math.max(1, v.deckCount);
  const topKitten = v.future && v.future[0] && v.future[0].k === 'kitten';
  const safeTop = v.future && v.future[0] && v.future[0].k !== 'kitten';
  const others = v.players.filter((q) => q !== me && !v.out.includes(q));
  const richest = [...others].sort((a, b) => v.handCounts[b] - v.handCounts[a])[0];
  const out = [];
  const play = (c, target) => out.push({ type: 'play', cardIds: [c.id], target });
  const pairs = {}; for (const c of hand.filter((x) => x.k === 'cat')) (pairs[c.cat] = pairs[c.cat] || []).push(c);
  const pair = Object.values(pairs).find((g) => g.length >= 2);
  if (level === 'easy') {
    if (rand() < 0.3) { const acts = hand.filter((c) => ['attack', 'skip', 'shuffle', 'future', 'favor'].includes(c.k)); if (acts.length) { const c = acts[Math.floor(rand() * acts.length)]; play(c, others[Math.floor(rand() * others.length)]); } }
    out.push({ type: 'draw' }); return out;
  }
  if (safeTop) { out.push({ type: 'draw' }); return out; }
  if (topKitten || risk > (level === 'hard' ? 0.25 : 0.35)) {
    if (topKitten && one('shuffle') && level === 'hard' && !one('defuse')) play(one('shuffle'));
    if (one('attack')) play(one('attack')); if (one('skip')) play(one('skip'));
    if (topKitten && one('shuffle')) play(one('shuffle'));
  }
  if (level === 'hard' && !v.future && one('future') && risk > 0.12) play(one('future'));
  if (pair && (level === 'hard' || rand() < 0.5)) out.push({ type: 'play', cardIds: pair.slice(0, 2).map((c) => c.id), target: richest });
  if (one('favor') && level === 'hard' && risk > 0.2) play(one('favor'), richest);
  out.push({ type: 'draw' });
  return out;
}
module.exports = { 'exploding-kittens': { choose } };
