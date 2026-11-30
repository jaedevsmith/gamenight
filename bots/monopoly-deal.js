'use strict';
// Monopoly Deal bot. One play per call (the runner calls again while it's still Claude's move).
// Hard: chases sets (Deal Breaker, Sly Deal, Forced Deal toward a set), charges the biggest rent it can
// (doubled when it pays), saves Just Say No for things that matter, pays debts with the least useful cards.
// Medium: same game, a bit looser (and the runner slips now and then). Easy: lays down what it draws,
// banks money, charges rent sometimes, rarely uses the nasty cards, and never says no.
const R = require('../public/games/monopoly-deal-rules');

const rnd = Math.random;
const byColor = (sets) => {
  const out = {};
  for (const s of sets) {
    const o = (out[s.color] = out[s.color] || { have: 0, complete: false, sets: [] });
    o.have = Math.max(o.have, s.cards.length);
    o.complete = o.complete || s.complete;
    o.sets.push(s);
  }
  return out;
};
const need = (mine, color) => R.COLORS[color].size - ((mine[color] && !mine[color].complete && mine[color].have) || 0);

// How much a card on my table is worth keeping (higher = keep).
function keepScore(card, set) {
  const size = R.COLORS[set.color].size;
  let k = card.value + (set.cards.length / size) * 6;
  if (set.complete) k += 20;
  if (card === set.house) k = 3 + (set.hotel ? 1 : 0);
  if (card === set.hotel) k = 2;
  return k;
}

// Pay at least `amount` with the least loss: smallest overpay from the bank first, then the least useful table cards.
function payment(v, me, amount) {
  const bank = [...v.banks[me]].filter(R.canPay).sort((a, b) => b.value - a.value);
  const table = [];
  for (const s of v.sets[me]) for (const c of [...s.cards, s.house, s.hotel].filter(Boolean)) if (R.canPay(c)) table.push({ c, k: keepScore(c, s), s });
  const bankTotal = R.cardsValue(bank);
  if (bankTotal >= amount) {
    // Best subset of bank cards: smallest total that's still enough (bank is small; brute force capped).
    const list = bank.slice(0, 14);
    let best = null;
    for (let m = 1; m < 1 << list.length; m++) {
      let t = 0;
      for (let i = 0; i < list.length; i++) if (m & (1 << i)) t += list[i].value;
      if (t >= amount && (!best || t < best.t || (t === best.t && popcount(m) < popcount(best.m)))) best = { t, m };
    }
    return list.filter((_, i) => best.m & (1 << i)).map((c) => c.id);
  }
  const ids = bank.map((c) => c.id);
  let total = bankTotal;
  table.sort((a, b) => a.k - b.k);
  for (const { c, s } of table) {
    if (total >= amount) break;
    if (c === s.house && s.hotel && !ids.includes(s.hotel.id)) { ids.push(s.hotel.id); total += s.hotel.value; }
    ids.push(c.id);
    total += c.value;
  }
  return ids;
}
const popcount = (m) => { let n = 0; while (m) { n += m & 1; m >>= 1; } return n; };

function answer(v, me, level) {
  const p = v.pending;
  const jsno = v.hand.find((c) => c.action === 'justsayno');
  const sayNo = (card) => ({ type: 'sayno', card: card.id });
  if (p.by === me) {
    // Someone said no to me. Say no back if it's worth it.
    const t = Object.keys(p.targets).find((x) => p.targets[x].stage === 'actor');
    const big = p.kind === 'dealbreaker' || (p.kind === 'pay' && p.amount >= 5) || p.kind === 'sly' || p.kind === 'forced';
    if (jsno && level !== 'easy' && big) return [{ ...sayNo(jsno), target: t }, { type: 'accept', target: t }];
    return [{ type: 'accept', target: t }];
  }
  const mine = byColor(v.sets[me]);
  let worth = false;
  if (p.kind === 'dealbreaker') worth = true;
  else if (p.kind === 'sly' || p.kind === 'forced') {
    const s = v.sets[me].find((x) => x.cards.some((c) => c.id === p.take));
    worth = !!s && (s.cards.length >= R.COLORS[s.color].size - 1 || level === 'hard');
  } else if (p.kind === 'pay') {
    const bankTotal = R.cardsValue(v.banks[me]);
    worth = p.amount >= (level === 'hard' ? 4 : 5) || bankTotal < p.amount; // big debt, or it would cost properties
  }
  const out = [];
  if (jsno && worth && (level === 'hard' || (level === 'medium' && (p.kind === 'dealbreaker' || rnd() < 0.5)))) out.push(sayNo(jsno));
  if (p.kind === 'pay') out.push({ type: 'pay', cards: payment(v, me, p.amount) });
  else out.push({ type: 'accept' });
  return out;
}

function discardPick(v) {
  const n = v.hand.length - v.handMax;
  const rank = (c) => (c.action === 'justsayno' ? 100 : c.action === 'dealbreaker' ? 90 : c.kind === 'property' || c.kind === 'wild' ? 60 + c.value : c.kind === 'money' ? 40 + c.value : c.kind === 'rent' ? 30 : c.action === 'slydeal' || c.action === 'forceddeal' ? 35 : 10 + c.value);
  return [...v.hand].sort((a, b) => rank(a) - rank(b)).slice(0, n).map((c) => c.id);
}

function turnOptions(v, me, level) {
  const opts = [];
  const hand = v.hand;
  const mine = byColor(v.sets[me]);
  const opps = v.players.filter((p) => p !== me);
  const assets = (p) => R.cardsValue(v.banks[p]) + v.sets[p].reduce((a, s) => a + R.cardsValue(s.cards.filter(R.canPay)) + (s.house ? 3 : 0) + (s.hotel ? 4 : 0), 0);
  const myComplete = new Set(v.complete[me]);
  const easy = level === 'easy';
  const playsLeft = v.playsLeft;

  // 1. Deal Breaker: best complete set on the table (one I don't already have first).
  for (const c of hand.filter((x) => x.action === 'dealbreaker')) {
    if (easy && rnd() < 0.8) break;
    const targets = [];
    for (const p of opps) for (const s of v.sets[p]) if (s.complete) targets.push({ p, s, score: (myComplete.has(s.color) ? 0 : 50) + s.rent });
    targets.sort((a, b) => b.score - a.score);
    if (targets.length) opts.push({ type: 'dealbreaker', card: c.id, target: targets[0].p, color: targets[0].s.color });
  }
  // 2. Properties: the ones that finish or advance a set first.
  const propOpts = [];
  for (const c of hand.filter((x) => x.kind === 'property' || x.kind === 'wild')) {
    let best = null;
    for (const color of c.colors) {
      const left = need(mine, color);
      const real = c.colors.length > 2 ? !!(mine[color] && mine[color].have) : true; // an any-color wild goes with something
      if (!real) continue;
      const score = (left === 1 ? 40 : 0) + (mine[color] ? mine[color].have * 5 : 0) + R.COLORS[color].rent[R.COLORS[color].rent.length - 1];
      if (!best || score > best.score) best = { color, score };
    }
    if (best) propOpts.push({ score: best.score, move: { type: 'property', card: c.id, color: best.color } });
  }
  propOpts.sort((a, b) => b.score - a.score);
  // 3. Sly Deal / Forced Deal toward a set.
  const stealable = [];
  for (const p of opps) for (const s of v.sets[p]) if (!s.complete) for (const card of s.cards) {
    const colors = card.kind === 'property' ? [card.color] : card.colors.length === 2 ? card.colors : [];
    for (const color of colors) {
      const left = need(mine, color);
      stealable.push({ p, card, color, score: (left === 1 ? 60 : 0) + (mine[color] ? mine[color].have * 8 : 0) + card.value });
    }
  }
  stealable.sort((a, b) => b.score - a.score);
  const steals = [];
  for (const c of hand.filter((x) => x.action === 'slydeal')) {
    if (easy && rnd() < 0.5) break;
    if (stealable.length && (level === 'hard' ? true : stealable[0].score >= 40)) steals.push({ score: stealable[0].score, move: { type: 'sly', card: c.id, target: stealable[0].p, take: stealable[0].card.id } });
  }
  for (const c of hand.filter((x) => x.action === 'forceddeal')) {
    if (easy || (level === 'medium' && rnd() < 0.6)) break;
    const give = v.sets[me].filter((s) => !s.complete).flatMap((s) => s.cards.map((card) => ({ card, s }))).sort((a, b) => a.s.cards.length - b.s.cards.length || a.card.value - b.card.value)[0];
    const take = stealable.find((x) => !give || x.color !== give.s.color);
    if (give && take && take.score >= 40) steals.push({ score: take.score - 5, move: { type: 'forced', card: c.id, target: take.p, take: take.card.id, give: give.card.id } });
  }
  // 4. Rent: the most it can collect.
  const rents = [];
  const doubles = hand.filter((x) => x.action === 'doublerent');
  for (const c of hand.filter((x) => x.kind === 'rent')) {
    for (const color of c.colors) {
      if (!mine[color]) continue;
      const amount = Math.max(...mine[color].sets.map((s) => s.rent));
      const wild = c.colors.length > 2;
      const victims = wild ? [...opps].sort((a, b) => assets(b) - assets(a)).slice(0, 1) : opps.filter((p) => assets(p) > 0);
      if (!victims.length) continue;
      const value = victims.reduce((a, p) => a + Math.min(assets(p), amount), 0);
      const d = level === 'hard' && doubles.length && playsLeft >= 2 && amount >= 3 ? [doubles[0].id] : [];
      rents.push({ score: value * (d.length ? 2 : 1), move: { type: 'rent', card: c.id, color, ...(wild ? { target: victims[0] } : {}), ...(d.length ? { doubles: d } : {}) } });
    }
  }
  rents.sort((a, b) => b.score - a.score);
  // 5. Debts and birthdays.
  const collect = [];
  for (const c of hand.filter((x) => x.action === 'debtcollector')) {
    const rich = [...opps].sort((a, b) => assets(b) - assets(a))[0];
    if (assets(rich) > 0) collect.push({ score: Math.min(5, assets(rich)), move: { type: 'debt', card: c.id, target: rich } });
  }
  for (const c of hand.filter((x) => x.action === 'birthday')) if (opps.some((p) => assets(p) > 0)) collect.push({ score: opps.reduce((a, p) => a + Math.min(2, assets(p)), 0), move: { type: 'birthday', card: c.id } });
  // 6. Buildings.
  const builds = [];
  for (const c of hand.filter((x) => x.action === 'house' || x.action === 'hotel')) {
    for (const s of v.sets[me]) if (s.complete && !R.noBuildings(s.color) && (c.action === 'house' ? !s.house : s.house && !s.hotel)) builds.push({ type: 'build', card: c.id, color: s.color });
  }

  // Order of business.
  if (easy) {
    opts.push(...propOpts.map((x) => x.move));
    if (rnd() < 0.5) opts.push(...rents.slice(0, 1).map((x) => x.move));
  } else {
    // A play that finishes a set comes first: a property, then a steal.
    opts.push(...propOpts.filter((x) => x.score >= 40).map((x) => x.move));
    opts.push(...steals.filter((x) => x.score >= 60).map((x) => x.move));
    if (rents.length && rents[0].score >= 6) opts.push(rents[0].move);
    opts.push(...propOpts.filter((x) => x.score < 40).map((x) => x.move));
    opts.push(...steals.filter((x) => x.score < 60).map((x) => x.move));
    opts.push(...rents.filter((x) => x.score >= 2).map((x) => x.move));
  }
  opts.push(...collect.sort((a, b) => b.score - a.score).map((x) => x.move));
  opts.push(...builds);
  for (const c of hand.filter((x) => x.action === 'passgo')) if (playsLeft >= 2 || hand.length <= 2) opts.push({ type: 'passgo', card: c.id });
  // Money into the bank, biggest first; then spare action cards as money if the bank is thin.
  opts.push(...hand.filter((x) => x.kind === 'money').sort((a, b) => b.value - a.value).map((c) => ({ type: 'bank', card: c.id })));
  const bankTotal = R.cardsValue(v.banks[me]);
  if (bankTotal < (easy ? 3 : 6)) {
    const spare = hand.filter((x) => x.kind === 'action' && !['justsayno', 'dealbreaker'].includes(x.action) || (x.kind === 'rent' && !x.colors.some((c) => mine[c])));
    opts.push(...spare.sort((a, b) => b.value - a.value).map((c) => ({ type: 'bank', card: c.id })));
  }
  opts.push({ type: 'end' });
  // Never repeat the same option.
  const seen = new Set();
  return opts.filter((o) => { const k = JSON.stringify(o); if (seen.has(k)) return false; seen.add(k); return true; });
}

function choose(v, me, level = 'hard') {
  if (v.pending) return answer(v, me, level);
  if (v.phase === 'discard') return [{ type: 'discard', cards: discardPick(v) }];
  return turnOptions(v, me, level);
}

module.exports = { choose, payment };
