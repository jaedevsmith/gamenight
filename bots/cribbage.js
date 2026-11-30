'use strict';
// Cribbage bot. Discards: tries all 15 ways to keep four, averaging the hand over every possible
// starter, and counts the two thrown cards for itself when it's the dealer and against itself when it isn't.
// Pegging: takes the most points now, and avoids leaving a count of 5 or 21 for an easy 15 or 31.
const { scoreHand, scorePeg, value } = require('../games/cribbage');

function buildDeck() {
  const cards = [];
  for (const s of ['S', 'H', 'D', 'C']) for (let r = 1; r <= 13; r++) cards.push({ r, s });
  return cards;
}

// Rough worth of two cards in a crib.
function cribGuess(a, b) {
  let p = 0;
  if (value(a) + value(b) === 15) p += 2;
  if (a.r === b.r) p += 2;
  if (Math.abs(a.r - b.r) === 1) p += 1;
  if (a.r === 5) p += 1.5;
  if (b.r === 5) p += 1.5;
  if (a.s === b.s) p += 0.3;
  return p + 3.5; // the other two cards and the starter add something too
}

// Every way to pick `k` cards (by position) out of `n`.
function combos(n, k, from = 0) {
  if (!k) return [[]];
  const out = [];
  for (let i = from; i <= n - k; i++) for (const rest of combos(n, k - 1, i + 1)) out.push([i, ...rest]);
  return out;
}
// Rough worth of one card in a crib (three- and four-handed games throw one each).
const cribOne = (c) => (c.r === 5 ? 2.5 : c.r === 11 ? 1 : value(c) === 10 ? 1 : 0.6) + 1;

function choose(v, me, level = 'hard') {
  const hand = v.hand;
  const toss = v.toss || 2;
  // The crib is ours when I deal or (four-handed) my partner does.
  const team = v.teams ? v.teams.find((t) => t.includes(me)) : [me];
  const ourCrib = team.includes(v.dealer);
  if (level === 'easy') {
    // Easy: keeps the four that count best on their own (no thought for the starter or the crib), pegs any card that fits.
    if (v.phase === 'discard') {
      const blank = { r: 0, s: 'X' };
      const opts = [];
      for (const out of combos(hand.length, toss)) {
        const keep = hand.filter((_, k) => !out.includes(k));
        opts.push({ ids: out.map((k) => hand[k].id), s: scoreHand(keep, blank, false).total + Math.random() });
      }
      return opts.sort((a, b) => b.s - a.s).map((o) => ({ type: 'discard', cardIds: o.ids }));
    }
    const fits = hand.filter((c) => v.count + value(c) <= 31).sort(() => Math.random() - 0.5);
    return [...fits, ...hand].map((c) => ({ type: 'play', cardId: c.id }));
  }
  if (v.phase === 'discard') {
    const mine = new Set(hand.map((c) => `${c.r}${c.s}`));
    const starters = buildDeck().filter((c) => !mine.has(`${c.r}${c.s}`));
    const options = [];
    for (const out of combos(hand.length, toss)) {
      const keep = hand.filter((_, k) => !out.includes(k));
      let sum = 0;
      for (const st of starters) sum += scoreHand(keep, st, false).total;
      const thrown = out.map((k) => hand[k]);
      const crib = thrown.length === 2 ? cribGuess(thrown[0], thrown[1]) : cribOne(thrown[0]);
      const cribWeight = level === 'hard' ? 1 : 0; // medium doesn't think about the crib
      options.push({ ids: thrown.map((c) => c.id), ev: sum / starters.length + cribWeight * (ourCrib ? crib : -crib) });
    }
    options.sort((a, b) => b.ev - a.ev);
    return options.map((o) => ({ type: 'discard', cardIds: o.ids }));
  }
  const seq = v.pegged.slice(v.pegged.length - v.seqLength).map((p) => p.card);
  const playable = hand.filter((c) => v.count + value(c) <= 31);
  const scored = playable.map((c) => {
    const count = v.count + value(c);
    let s = scorePeg([...seq, c]).total * 10;
    if (count === 5 || count === 21) s -= 8;
    if (count < 15 && count + 10 >= 15 && count !== 5) s -= 1; // leaves room for a 15
    if (seq.length && seq[seq.length - 1].r === c.r) s -= 2; // pairs invite three of a kind
    if (!seq.length && c.r === 5) s -= 6; // don't lead a 5
    s -= value(c) * 0.1; // keep big cards for later, mildly
    return { c, s };
  });
  scored.sort((a, b) => b.s - a.s);
  return [...scored, ...hand.map((c) => ({ c }))].map(({ c }) => ({ type: 'play', cardId: c.id }));
}

module.exports = { choose };
