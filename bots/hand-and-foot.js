'use strict';
// Hand and Foot bot: opens as soon as its naturals (plus a few wilds) reach the round minimum,
// keeps feeding naturals into its melds, uses wilds to finish books, picks up the pile when it holds
// a pair of the top card, and throws threes and loose cards. It goes out once it has both kinds of book.
const R = require('../public/games/handfoot-rules');

const MELDABLE = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 1];

function groupsFrom(hand, wildBudget) {
  const wilds = hand.filter(R.isWild);
  const groups = [];
  let w = 0;
  for (const r of MELDABLE) {
    const nat = hand.filter((c) => c.r === r);
    if (nat.length >= 3) groups.push(nat.slice(0, R.BOOK));
    else if (nat.length === 2 && w < Math.min(wildBudget, wilds.length)) groups.push([...nat, wilds[w++]]);
  }
  return { groups, wildsLeft: wilds.slice(w) };
}

// Easy never picks up the pile and never spends wilds to finish books. Medium uses wilds but never picks up the pile.
function choose(v, me, level = 'hard') {
  const hand = v.hand;
  const mine = v.melds[(v.sideOf && v.sideOf[me]) || me] || [];
  const opened = v.opened[me];
  const top = v.discardTop;

  if (v.step === 'draw') {
    const canPick = level === 'hard' && opened && top && !R.isWild(top) && !R.isThree(top) && hand.filter((c) => c.r === top.r).length >= 2;
    return canPick ? [{ type: 'pickup' }, { type: 'draw' }] : [{ type: 'draw' }, { type: 'pickup' }];
  }

  const opts = [];
  const ids = (cards) => cards.map((c) => c.id);
  if (!opened) {
    // Opening: as few wilds as it takes to reach the minimum.
    for (let budget = 0; budget <= 4; budget++) {
      const { groups, wildsLeft } = groupsFrom(hand, budget);
      const padded = groups.map((g) => [...g]);
      let worth = padded.reduce((a, g) => a + R.meldValue(g), 0);
      // Still short: hang spare wilds on the biggest groups.
      for (const wcard of wildsLeft) {
        if (worth >= v.minimum) break;
        const g = padded.filter((x) => x.length < R.BOOK && x.filter(R.isWild).length + 1 < x.filter((c) => !R.isWild(c)).length).sort((a, b) => b.length - a.length)[0];
        if (!g) break;
        g.push(wcard);
        worth += R.meldValue([wcard]);
      }
      if (padded.length && worth >= v.minimum) {
        opts.push({ type: 'meld', groups: padded.map(ids) });
        // Smaller fallback in case the foot rule wants more cards kept back.
        if (padded.length > 1) opts.push({ type: 'meld', groups: padded.slice(0, -1).map(ids) });
        break;
      }
    }
  } else {
    mine.forEach((m, i) => {
      if (R.isBook(m)) return;
      const nat = hand.filter((c) => c.r === m.r).slice(0, R.BOOK - m.cards.length);
      if (nat.length) {
        opts.push({ type: 'add', meld: i, cardIds: ids(nat) });
        if (nat.length > 1) opts.push({ type: 'add', meld: i, cardIds: ids(nat.slice(0, -1)) });
      }
    });
    const openRanks = new Set(mine.filter((m) => !R.isBook(m)).map((m) => m.r));
    for (const r of MELDABLE) {
      if (openRanks.has(r)) continue;
      const nat = hand.filter((c) => c.r === r);
      if (nat.length >= 3) opts.push({ type: 'meld', groups: [ids(nat.slice(0, R.BOOK))] });
    }
    // Wilds finish books: on the fullest melds first, and make a dirty book if there isn't one yet.
    const wilds = hand.filter(R.isWild);
    if (wilds.length && level !== 'easy') {
      const needDirty = !mine.some((m) => R.isBook(m) && !R.isClean(m));
      const haveClean = mine.some((m) => R.isBook(m) && R.isClean(m));
      mine
        .map((m, i) => ({ m, i }))
        .filter(({ m }) => !R.isBook(m) && m.cards.length >= 5 && (needDirty || wilds.length > 3 || (haveClean && wilds.length > 1)))
        .sort((a, b) => b.m.cards.length - a.m.cards.length)
        .forEach(({ i }) => opts.push({ type: 'add', meld: i, cardIds: [wilds[0].id] }));
    }
  }

  // Discard. Going out when it can; otherwise red threes, black threes, then loose cards.
  if (v.inFoot[me] && hand.length === 1) return [...opts, { type: 'discard', cardId: hand[0].id }];
  const count = (r) => hand.filter((c) => c.r === r).length;
  const openRanks = new Set(mine.filter((m) => !R.isBook(m)).map((m) => m.r));
  const rank = (c) => {
    if (R.isThree(c)) return R.isRed(c) ? -2000 : -1000;
    if (R.isWild(c)) return 5000;
    if (openRanks.has(c.r)) return 3000;
    return count(c.r) * 100 + R.cardValue(c);
  };
  const order = [...hand].sort((a, b) => rank(a) - rank(b));
  for (const c of order) opts.push({ type: 'discard', cardId: c.id });
  return opts;
}

module.exports = { choose };
