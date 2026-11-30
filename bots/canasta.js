'use strict';
// Canasta bot. Opens as soon as its naturals (plus a few wilds) reach the side's minimum, feeds naturals
// into its melds, spends wilds to finish canastas, takes the discard pile when it can use the top card
// (Easy never does; Medium only for a pile worth having), goes out once its side has the canastas, and
// discards black threes and loose cards, steering clear of ranks the other sides have down (Hard).
const R = require('../public/games/canasta-rules');

const MELDABLE = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 1];
const ids = (cards) => cards.map((c) => c.id);

// New melds from a hand: groups of three or more naturals, plus pairs topped up with a wild while
// the wild budget lasts. Ranks in `skip` are left alone.
function groupsFrom(hand, wildBudget, skip = new Set()) {
  const wilds = hand.filter(R.isWild);
  const groups = [];
  let w = 0;
  for (const r of MELDABLE) {
    if (skip.has(r)) continue;
    const nat = hand.filter((c) => c.r === r);
    if (nat.length >= 3) groups.push(nat);
    else if (nat.length === 2 && w < Math.min(wildBudget, wilds.length)) groups.push([...nat, wilds[w++]]);
  }
  return { groups, wildsLeft: wilds.slice(w) };
}

// Opening melds worth at least `need`, using as few wilds as it can.
function opening(hand, need, skip = new Set(), bonus = 0) {
  for (let budget = 0; budget <= 4; budget++) {
    const { groups, wildsLeft } = groupsFrom(hand, budget, skip);
    const padded = groups.map((g) => [...g]);
    let worth = bonus + padded.reduce((a, g) => a + R.meldValue(g), 0);
    for (const wcard of wildsLeft) {
      if (worth >= need) break;
      const g = padded.filter((x) => x.filter(R.isWild).length < R.MAX_WILDS).sort((a, b) => b.length - a.length)[0];
      if (!g) break;
      g.push(wcard);
      worth += R.cardValue(wcard);
    }
    if (worth >= need && (padded.length || bonus)) return padded;
  }
  return null;
}

function choose(v, me, level = 'hard') {
  const hand = v.hand;
  const k = v.sideOf[me];
  const mine = v.melds[k] || [];
  const opened = v.opened[me];
  const top = v.discardTop;
  const theirRanks = new Set(Object.entries(v.melds).filter(([s]) => s !== k).flatMap(([, ms]) => ms.map((m) => m.r)));

  if (v.step === 'draw') {
    const opts = [];
    const worthIt = level === 'hard' || (level === 'medium' && (v.pileCount >= 3 || mine.some((m) => m.r === top.r)));
    const easyOk = level === 'easy' && opened && mine.some((m) => m.r === top.r);
    if (v.pileOk && (easyOk || (level !== 'easy' && worthIt))) {
      if (opened) opts.push({ type: 'pickup' });
      else {
        // Not on the table yet: the top card plus two naturals, plus enough other melds for the minimum.
        const pair = hand.filter((c) => !R.isWild(c) && c.r === top.r).slice(0, 2);
        const rest = hand.filter((c) => !pair.includes(c));
        const topWorth = R.meldValue([top, ...pair]);
        const extra = opening(rest, v.minimum, new Set([top.r]), topWorth);
        if (extra) opts.push({ type: 'pickup', groups: extra.map(ids) });
      }
    }
    opts.push({ type: 'draw' });
    return opts;
  }

  const opts = [];
  if (!opened) {
    const groups = opening(hand, v.minimum);
    if (groups && groups.length) {
      opts.push({ type: 'meld', groups: groups.map(ids) });
      if (groups.length > 1) opts.push({ type: 'meld', groups: groups.slice(0, -1).map(ids) });
    }
  } else {
    // Naturals onto melds already down.
    mine.forEach((m, i) => {
      if (m.r === 3) return;
      const nat = hand.filter((c) => c.r === m.r);
      if (nat.length) {
        opts.push({ type: 'add', meld: i, cardIds: ids(nat) });
        if (nat.length > 1) opts.push({ type: 'add', meld: i, cardIds: ids(nat.slice(0, -1)) });
      }
    });
    const down = new Set(mine.map((m) => m.r));
    for (const r of MELDABLE) {
      if (down.has(r)) continue;
      const nat = hand.filter((c) => c.r === r);
      if (nat.length >= 3) {
        opts.push({ type: 'meld', groups: [ids(nat)] });
        if (nat.length > 3) opts.push({ type: 'meld', groups: [ids(nat.slice(0, 3))] });
      }
    }
    // Wilds finish canastas: on the fullest melds first, while the side still needs canastas
    // (or has wilds to spare). Easy keeps its wilds.
    const wilds = hand.filter(R.isWild);
    const have = mine.filter(R.isCanasta).length;
    if (wilds.length && level !== 'easy') {
      mine
        .map((m, i) => ({ m, i }))
        .filter(({ m }) => m.r !== 3 && !R.isCanasta(m) && m.cards.length >= (level === 'hard' ? 5 : 6) && m.cards.filter(R.isWild).length < R.MAX_WILDS && (have < v.need || wilds.length > 2))
        .sort((a, b) => b.m.cards.length - a.m.cards.length)
        .forEach(({ i }) => opts.push({ type: 'add', meld: i, cardIds: [wilds[0].id] }));
    }
    // Going out with black threes, when that's all that's left in the way.
    const blacks = hand.filter(R.isBlackThree);
    if (blacks.length >= 3 && have >= v.need && hand.length - blacks.length <= 1) opts.push({ type: 'meld', groups: [ids(blacks.slice(0, 4))] });
  }

  // Discard: black threes (they stop the next player taking the pile), then loose low cards.
  // Hard avoids feeding ranks the other sides have down. Wilds go last (they freeze the pile).
  const count = (r) => hand.filter((c) => c.r === r).length;
  const downRanks = new Set(mine.map((m) => m.r));
  const score = (c) => {
    if (R.isBlackThree(c)) return -1000;
    if (R.isWild(c)) return 5000;
    let s = count(c.r) * 100 + R.cardValue(c);
    if (downRanks.has(c.r)) s += 1500;
    if (level === 'hard' && theirRanks.has(c.r) && !v.frozen) s += 800;
    return s;
  };
  for (const c of [...hand].sort((a, b) => score(a) - score(b))) opts.push({ type: 'discard', cardId: c.id });
  return opts;
}

module.exports = { choose };
