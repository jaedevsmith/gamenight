'use strict';
// Phase 10 bot: works out how many cards it's still missing for its phase, draws and discards to
// shrink that number, lays the phase down as soon as it's complete, then hits everything it can.
// Skips get thrown at the opponent whenever it has one.
const R = require('../public/games/phase10-rules');

// Ways to fill one requirement from these cards. Each returns { used, missing }.
function fills(req, cards) {
  const wilds = cards.filter(R.isWild);
  const nat = cards.filter((c) => !R.isWild(c) && !R.isSkip(c));
  const out = [];
  const finish = (natUsed) => {
    const need = req.size - natUsed.length;
    const wildUse = Math.min(need, wilds.length, natUsed.length ? need : req.size - 1);
    out.push({ used: [...natUsed, ...wilds.slice(0, wildUse)], missing: need - wildUse });
  };
  if (req.kind === 'set') {
    for (let n = 1; n <= 12; n++) finish(nat.filter((c) => c.n === n).slice(0, req.size));
  } else if (req.kind === 'color') {
    for (const col of ['r', 'b', 'g', 'y']) finish(nat.filter((c) => c.c === col).slice(0, req.size));
  } else {
    for (let start = 1; start + req.size - 1 <= 12; start++) {
      const used = [];
      for (let n = start; n < start + req.size; n++) {
        const c = nat.find((x) => x.n === n);
        if (c) used.push(c);
      }
      finish(used);
    }
  }
  return out;
}

// The fewest cards still needed to complete the phase, and the groups that get there.
function plan(hand, reqs) {
  let best = null;
  const go = (i, left, groups, missing) => {
    if (best && missing > best.missing) return;
    if (i === reqs.length) {
      const wildsUsed = groups.flat().filter(R.isWild).length;
      if (!best || missing < best.missing || (missing === best.missing && wildsUsed < best.wilds)) best = { missing, groups, wilds: wildsUsed };
      return;
    }
    for (const f of fills(reqs[i], left)) go(i + 1, left.filter((c) => !f.used.includes(c)), [...groups, f.used], missing + f.missing);
  };
  go(0, hand, [], 0);
  return best;
}

function allGroups(laid) {
  const out = [];
  for (const [owner, groups] of Object.entries(laid || {})) if (groups) groups.forEach((g, i) => out.push({ owner, i, g }));
  return out;
}
const canHit = (card, laid) => allGroups(laid).some(({ g }) => R.hit(g, card, 'high') || R.hit(g, card, 'low'));

function choose(v, me, level = 'hard') {
  const hand = v.hand;
  const reqs = R.PHASES[v.phase[me] - 1];
  const laid = v.laid && v.laid[me];
  const missingAfterThrow = (cards) => Math.min(...cards.map((d) => plan(cards.filter((c) => c !== d), reqs).missing));

  if (v.step === 'draw') {
    const top = v.discardTop;
    let take = false;
    if (top && !R.isSkip(top)) {
      if (R.isWild(top)) take = true;
      else if (level === 'easy') take = false; // easy only ever grabs a wild
      else if (laid) take = canHit(top, v.laid);
      else take = plan([...hand, top], reqs).groups.flat().includes(top) && missingAfterThrow([...hand, top]) < missingAfterThrow(hand);
    }
    return take ? [{ type: 'draw', from: 'discard' }, { type: 'draw', from: 'deck' }] : [{ type: 'draw', from: 'deck' }, { type: 'draw', from: 'discard' }];
  }

  const opts = [];
  if (!laid) {
    const p = plan(hand, reqs);
    if (p.missing === 0) opts.push({ type: 'lay', groups: p.groups.map((g) => g.map((c) => c.id)) });
  } else {
    for (const c of hand) {
      if (R.isSkip(c)) continue;
      for (const { owner, i, g } of allGroups(v.laid)) {
        for (const end of ['high', 'low']) if (R.hit(g, c, end)) opts.push({ type: 'hit', owner, group: i, cardId: c.id, end });
      }
    }
  }
  // Discard: a Skip first, then whatever helps least.
  // Easy holds on to Skips and throws its highest card that isn't a wild.
  const skips = level === 'easy' ? [] : hand.filter(R.isSkip);
  if (level === 'easy') {
    const order = [...hand].sort((a, b) => (R.isWild(a) - R.isWild(b)) || R.points(b) - R.points(a));
    if (!laid) {
      const p = plan(hand, reqs);
      const keep = new Set(p.groups.flat());
      order.sort((a, b) => keep.has(a) - keep.has(b) || (R.isWild(a) - R.isWild(b)));
    }
    for (const c of order) opts.push({ type: 'discard', cardId: c.id });
    return opts;
  }
  let order;
  if (laid) order = [...hand].sort((a, b) => (canHit(a, v.laid) ? 1 : 0) - (canHit(b, v.laid) ? 1 : 0) || R.points(b) - R.points(a));
  else {
    const score = new Map(hand.map((d) => [d, plan(hand.filter((c) => c !== d), reqs).missing * 100 + (R.isWild(d) ? 1000 : 0) - R.points(d)]));
    order = [...hand].sort((a, b) => score.get(a) - score.get(b));
  }
  // A Skip goes to whoever is closest to winning: furthest along in phases, then fewest cards.
  const targets = [...(v.skipTargets || [])].sort((a, b) => (v.phase[b] - v.phase[a]) || (v.handCounts[a] - v.handCounts[b]));
  for (const c of skips) for (const t of targets.length ? targets : [null]) opts.push({ type: 'discard', cardId: c.id, ...(t ? { target: t } : {}) });
  for (const c of order) opts.push({ type: 'discard', cardId: c.id });
  return opts;
}

module.exports = { choose, plan };
