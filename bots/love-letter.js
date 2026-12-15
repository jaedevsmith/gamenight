'use strict';
// Claude for Love Letter. Easy plays at random (but never throws away the Princess). Medium follows the
// basics: guess what it knows with a Guard, otherwise the likeliest unseen card; Baron only with a
// strong card; keep the higher card. Hard also counts cards exactly, goes after the token leader, uses
// the Prince on a player it knows has the Princess, and plays the Handmaid when it's holding something
// worth protecting.
function choose(v, me, level) {
  const [a, b] = v.hand; const opps = v.players.filter((p) => p !== me && !v.out[p] && !v.protected[p]);
  const out = [];
  const guessFor = (t) => {
    if (v.knows[t] && v.knows[t] !== 1) return v.knows[t];
    let best = 2; let n = -1; for (let x = 2; x <= 8; x++) if (v.unseen[x] > n || (v.unseen[x] === n && level === 'hard' && x > best)) { n = v.unseen[x]; best = x; }
    return level === 'easy' ? 2 + Math.floor(Math.random() * 7) : best;
  };
  const leader = (arr) => [...arr].sort((x, y) => v.tokens[y] - v.tokens[x] || (v.knows[y] ? -1 : 0));
  const playOne = (card, keep) => {
    const acts = [];
    const add = (target, guess) => acts.push({ type: 'play', cardId: card.id, target, guess });
    if ([1, 2, 3, 6].includes(card.v)) {
      let ts = level === 'hard' ? leader(opps) : opps;
      if (card.v === 1) ts = [...ts].sort((x, y) => (v.knows[y] && v.knows[y] !== 1 ? 1 : 0) - (v.knows[x] && v.knows[x] !== 1 ? 1 : 0));
      if (card.v === 3 && level !== 'easy') ts = [...ts].sort((x, y) => ((v.knows[x] || 4.5) - (v.knows[y] || 4.5)));
      for (const t of ts) add(t, card.v === 1 ? guessFor(t) : undefined);
      add(null, 2);
    } else if (card.v === 5) {
      const princess = opps.find((t) => v.knows[t] === 8);
      if (princess) add(princess);
      for (const t of (level === 'hard' ? leader(opps) : opps)) add(t);
      if (keep.v !== 8) add(me);
      add(me);
    } else add(null);
    return acts;
  };
  if (level === 'easy') {
    const cards = [a, b].filter((c) => c.v !== 8).sort(() => Math.random() - 0.5);
    for (const c of cards) out.push(...playOne(c, c === a ? b : a));
    out.push(...playOne(a, b), ...playOne(b, a));
    return out;
  }
  // Score each choice of card to play.
  const score = (c, keep) => {
    if (c.v === 8) return -100;
    if (keep.v === 7 && (c.v === 5 || c.v === 6)) return -90;
    let sc = 10 - c.v + keep.v * 0.5;
    if (c.v === 1) { const known = opps.some((t) => v.knows[t] && v.knows[t] !== 1); sc += known ? 8 : 1; }
    if (c.v === 3) { const winsKnown = opps.some((t) => v.knows[t] && v.knows[t] < keep.v); sc += winsKnown ? 9 : keep.v >= 6 ? 2 : -6; }
    if (c.v === 5 && opps.some((t) => v.knows[t] === 8)) sc += 10;
    if (c.v === 4 && level === 'hard' && keep.v >= 6) sc += 3;
    if (c.v === 6 && keep.v <= 3) sc += 2;
    if (c.v === 7) sc += 1;
    return sc;
  };
  const choices = [[a, b], [b, a]].sort((x, y) => score(y[0], y[1]) - score(x[0], x[1]));
  for (const [c, k] of choices) out.push(...playOne(c, k));
  return out;
}
module.exports = { 'love-letter': { choose } };
