'use strict';
// Five Dice bot: chases straights when they're open and it has a start on one, otherwise keeps its
// most common face, and scores the box that beats "par" for that box by the most.
const R = require('../public/games/dice-rules');

const PAR = { ones: 2, twos: 5, threes: 8, fours: 11, fives: 14, sixes: 17, 'three-kind': 20, 'four-kind': 13, 'full-house': 16, 'small-straight': 22, 'large-straight': 24, 'five-kind': 12, chance: 22 };

function bestBox(dice, card) {
  const open = R.CATEGORIES.filter((c) => card[c] == null);
  const rated = open.map((c) => {
    const pts = R.score(c, dice, card);
    let worth = pts - PAR[c];
    // Upper-box bonus: three or more of a face is on pace for it.
    const up = R.UPPER.indexOf(c);
    if (up >= 0 && pts >= (up + 1) * 3) worth += 6;
    return { c, pts, worth };
  });
  rated.sort((a, b) => b.worth - a.worth);
  return rated[0];
}

function longestRun(dice) {
  const faces = [...new Set(dice)].sort();
  let best = [];
  let run = [];
  for (const f of faces) {
    run = run.length && f === run[run.length - 1] + 1 ? [...run, f] : [f];
    if (run.length > best.length) best = run;
  }
  return best;
}

// Hard: works out the exact odds. For every way of holding dice it averages the best box over every
// possible reroll, looking ahead through both rolls that are left.
const keyOf = (dice) => [...dice].sort().join('');
function rollDistribution(k) {
  // Every multiset of k dice with its probability.
  const out = new Map();
  const total = 6 ** k;
  const rec = (n, cur) => {
    if (n === 0) {
      const key = keyOf(cur);
      out.set(key, (out.get(key) || 0) + 1 / total);
      return;
    }
    for (let f = 1; f <= 6; f++) rec(n - 1, [...cur, f]);
  };
  rec(k, []);
  return [...out.entries()].map(([key, prob]) => ({ dice: key ? key.split('').map(Number) : [], prob }));
}
const DIST = [0, 1, 2, 3, 4, 5].map(rollDistribution);
function subsets(dice) {
  const seen = new Map();
  for (let mask = 0; mask < 32; mask++) {
    const held = dice.filter((_, i) => mask & (1 << i));
    const key = keyOf(held);
    if (!seen.has(key)) seen.set(key, { held, mask });
  }
  return [...seen.values()];
}
function hardHold(dice, card, rollsLeft) {
  const valueCache = new Map();
  const value = (d) => {
    const k = keyOf(d);
    if (!valueCache.has(k)) valueCache.set(k, bestBox(d, card).worth);
    return valueCache.get(k);
  };
  const e1Cache = new Map(); // expected value after one more roll, holding these
  const e1 = (held) => {
    const k = keyOf(held);
    if (!e1Cache.has(k)) e1Cache.set(k, DIST[5 - held.length].reduce((a, o) => a + o.prob * value([...held, ...o.dice]), 0));
    return e1Cache.get(k);
  };
  const v1Cache = new Map(); // best you can do with one roll left from these dice
  const v1 = (d) => {
    const k = keyOf(d);
    if (!v1Cache.has(k)) v1Cache.set(k, Math.max(value(d), ...subsets(d).map(({ held }) => e1(held))));
    return v1Cache.get(k);
  };
  const ev = (held) => (rollsLeft >= 2 ? DIST[5 - held.length].reduce((a, o) => a + o.prob * v1([...held, ...o.dice]), 0) : e1(held));
  let best = { mask: 31, ev: value(dice) }; // scoring now
  for (const { held, mask } of subsets(dice)) {
    if (held.length === 5) continue;
    const e = ev(held);
    if (e > best.ev + 1e-9) best = { mask, ev: e };
  }
  return best.mask;
}

function choose(v, me, level = 'hard') {
  const card = v.cards[me];
  if (v.rollsLeft === 3) return [{ type: 'roll' }];
  const dice = v.dice;
  const open = R.CATEGORIES.filter((c) => card[c] == null);
  if (level === 'easy') {
    // Easy: keeps its most common face, rerolls the rest, and scores whatever box pays the most right now.
    const byPoints = [...open].sort((a, b) => R.score(b, dice, card) - R.score(a, dice, card));
    const scoreIt = byPoints.map((c) => ({ type: 'score', category: c }));
    if (v.rollsLeft === 0 || new Set(dice).size === 1) return scoreIt;
    const counts = [0, 0, 0, 0, 0, 0, 0];
    for (const d of dice) counts[d]++;
    let face = 6;
    for (let f = 6; f >= 1; f--) if (counts[f] > counts[face]) face = f;
    return [{ type: 'roll', hold: dice.map((d) => d === face) }, ...scoreIt];
  }
  const best = bestBox(dice, card);
  const scoreIt = [{ type: 'score', category: best.c }, ...open.map((c) => ({ type: 'score', category: c }))];
  if (v.rollsLeft === 0) return scoreIt;
  if (level === 'hard') {
    const mask = hardHold(dice, card, v.rollsLeft);
    if (mask === 31) return scoreIt;
    return [{ type: 'roll', hold: dice.map((_, i) => !!(mask & (1 << i))) }, ...scoreIt];
  }
  return mediumChoose(v, card, dice, best, scoreIt);
}

// Medium: rules of thumb (chase straights, collect the most common face).
function mediumChoose(v, card, dice, best, scoreIt) {
  if ((best.c === 'five-kind' && best.pts) || (best.c === 'large-straight' && best.pts) || (best.c === 'small-straight' && best.pts && card['large-straight'] != null) || (best.c === 'full-house' && best.pts && best.worth >= 8)) return scoreIt;
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const d of dice) counts[d]++;
  const maxCount = Math.max(...counts);
  const run = longestRun(dice);
  let keepFaces = null;
  let keepFace = 0;
  const straightOpen = card['large-straight'] == null || card['small-straight'] == null;
  if (straightOpen && maxCount < 3 && run.length >= 3) keepFaces = run;
  else if (maxCount >= 2) {
    let bestScore = -1;
    for (let f = 1; f <= 6; f++) {
      if (counts[f] < 2) continue;
      const s = counts[f] * 10 + f + (card[R.UPPER[f - 1]] == null ? 5 : 0);
      if (s > bestScore) { bestScore = s; keepFace = f; }
    }
  } else if (card.chance == null || card['three-kind'] == null) keepFace = 6;
  const used = new Set();
  const hold = dice.map((d) => {
    if (keepFaces) {
      if (keepFaces.includes(d) && !used.has(d)) { used.add(d); return true; }
      return false;
    }
    return d === keepFace;
  });
  if (hold.every(Boolean)) return scoreIt;
  return [{ type: 'roll', hold }, ...scoreIt];
}

module.exports = { choose };
