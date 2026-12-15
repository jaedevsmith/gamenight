'use strict';
// Claude for the classic card games in games/cards.
const shuffled = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((x) => x[1]);
const B = {};

// Crazy Eights: hold eights for last, dump high cards, switch to the suit it holds most.
B['crazy-eights'] = (v, me, level) => {
  const play = v.hand.filter((c) => v.playable.includes(c.id));
  const counts = { S: 0, H: 0, C: 0, D: 0 };
  for (const c of v.hand) if (c.r !== 8) counts[c.s]++;
  const suit = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
  const val = (c) => (level === 'easy' ? Math.random() : (c.r === 8 ? -10 : 0) + (c.r > 10 ? 2 : c.r / 10) + counts[c.s] * 0.5);
  return [...play.sort((a, b) => val(b) - val(a)).map((c) => ({ type: 'play', cardId: c.id, suit: c.r === 8 ? suit : undefined })), { type: 'draw' }];
};

// Go Fish: Hard remembers what others asked for (they hold it) and asks for its biggest groups.
B['go-fish'] = (v, me, level) => {
  const others = v.players.filter((p) => p !== me && v.handCounts[p] > 0);
  const ranks = [...new Set(v.hand.map((c) => c.r))];
  const moves = [];
  if (level !== 'easy') for (let i = v.asks.length - 1; i >= 0; i--) { const a = v.asks[i]; if (a.by !== me && others.includes(a.by) && ranks.includes(a.rank)) moves.push({ type: 'ask', from: a.by, rank: a.rank }); }
  const byCount = ranks.sort((a, b) => v.hand.filter((c) => c.r === b).length - v.hand.filter((c) => c.r === a).length);
  const asked = new Set(v.asks.filter((a) => a.by === me).slice(-3).map((a) => a.rank));
  for (const r of level === 'easy' ? shuffled(ranks) : [...byCount.filter((r) => !asked.has(r)), ...byCount]) for (const p of shuffled(others)) moves.push({ type: 'ask', from: p, rank: r });
  return moves;
};

B.war = () => [{ type: 'flip' }];

// Old Maid: no skill in the draw, but it does shuffle so nobody can track the Old Maid.
B['old-maid'] = (v) => (v.from ? [{ type: 'take', index: Math.floor(Math.random() * v.handCounts[v.from]) }] : []);


// ---------- Blackjack ----------
// Hard plays basic strategy; Medium a simple version; Easy hits until 15.
const BJ = require('../games/cards/blackjack');
B.blackjack = (v, me, level) => {
  if (v.phase === 'bet') {
    const c = v.chips[me];
    const amt = [...BJ.BETS].reverse().find((b) => b <= Math.max(10, c / (level === 'easy' ? 5 : 15))) || 10;
    return [{ type: 'bet', amount: Math.min(amt, c) }, { type: 'bet', amount: 10 }];
  }
  const seat = v.seats[me]; const h = seat[seat.active]; const { total, soft } = BJ.val(h.cards);
  const up = Math.min(v.dealer[0].r === 14 ? 11 : v.dealer[0].r, 10) === 11 ? 11 : Math.min(v.dealer[0].r, 10);
  const two = h.cards.length === 2;
  if (level === 'easy') return [{ type: total < 15 ? 'hit' : 'stand' }];
  if (level === 'hard' && v.canSplit) { const r = Math.min(h.cards[0].r, 10); if (h.cards[0].r === 14 || r === 8 || (r === 9 && ![7, 10, 11].includes(up)) || ([2, 3, 7].includes(r) && up <= 7) || (r === 6 && up <= 6)) return [{ type: 'split' }, { type: 'hit' }]; }
  if (two && level === 'hard' && ((total === 11) || (total === 10 && up <= 9) || (total === 9 && up >= 3 && up <= 6) || (soft && total >= 15 && total <= 18 && up >= 4 && up <= 6))) return [{ type: 'double' }, { type: 'hit' }];
  if (soft) return [{ type: total <= 17 || (total === 18 && up >= 9) ? 'hit' : 'stand' }];
  if (total <= 11) return [{ type: 'hit' }];
  if (total >= 17) return [{ type: 'stand' }];
  if (level === 'medium') return [{ type: total < 15 ? 'hit' : 'stand' }];
  return [{ type: total === 12 ? (up >= 4 && up <= 6 ? 'stand' : 'hit') : up <= 6 ? 'stand' : 'hit' }];
};

// ---------- Gin Rummy ----------
const GM = require('../games/cards/gin-rummy-melds');
B['gin-rummy'] = (v, me, level) => {
  if (v.phase === 'draw') {
    if (!v.top) return [{ type: 'stock' }];
    const now = GM.best(v.hand).dead;
    const with1 = Math.min(...v.hand.map((c) => GM.best([...v.hand.filter((x) => x !== c), v.top]).dead));
    const take = level === 'easy' ? Math.random() < 0.3 : with1 < now - (level === 'hard' ? 0 : 2);
    return [{ type: take ? 'discard' : 'stock' }, { type: 'stock' }];
  }
  const opts = v.hand.filter((c) => c.id !== v.drawn || true).map((c) => ({ c, b: GM.best(v.hand.filter((x) => x !== c)) }));
  opts.sort((a, b) => a.b.dead - b.b.dead || b.c.r - a.c.r);
  const out = [];
  const best = opts[0];
  const knockAt = level === 'hard' ? (v.stockCount > 20 ? 6 : 10) : level === 'medium' ? 10 : 4;
  if (best.b.dead === 0) out.push({ type: 'gin', cardId: best.c.id });
  if (best.b.dead <= knockAt) out.push({ type: 'knock', cardId: best.c.id });
  const order = level === 'easy' ? opts.sort(() => Math.random() - 0.5) : opts;
  for (const o of order) out.push({ type: 'drop', cardId: o.c.id });
  return out;
};

// ---------- Thirty-One ----------
const T31 = require('../games/cards/thirty-one');
B['thirty-one'] = (v, me, level) => {
  const sc = v.myScore;
  if (v.phase === 'draw') {
    const knockAt = level === 'hard' ? 27 : level === 'medium' ? 25 : 22;
    if (!v.knocker && sc >= knockAt && v.roundNo + v.moveNo > 0) return [{ type: 'knock' }, { type: 'stock' }];
    const withTop = v.top ? Math.max(...v.hand.map((c) => T31.score([...v.hand.filter((x) => x !== c), v.top]))) : 0;
    return [{ type: withTop > sc + (level === 'easy' ? 5 : 1) ? 'discard' : 'stock' }, { type: 'stock' }];
  }
  const opts = v.hand.map((c) => ({ c, s: T31.score(v.hand.filter((x) => x !== c)) })).sort((a, b) => b.s - a.s);
  if (level === 'easy') opts.sort(() => Math.random() - 0.5);
  return opts.map((o) => ({ type: 'toss', cardId: o.c.id }));
};

// ---------- Six-Card Golf ----------
const G6 = require('../games/cards/six-card-golf');
B['six-card-golf'] = (v, me, level) => {
  const grid = v.grids[me];
  const hidden = grid.map((c, i) => (c ? -1 : i)).filter((i) => i >= 0);
  if (v.phase === 'flip2') return hidden.map((i) => ({ type: 'flip', index: i }));
  // Value of putting card x at spot i (lower is better), counting a column pair.
  const cost = (x, i) => { const partner = grid[i < 3 ? i + 3 : i - 3]; if (partner && partner.r === x.r) return -G6.pts(partner); return G6.pts(x); };
  const guess = 4.5; // average face-down card
  const gain = (x) => Math.max(...grid.map((c, i) => (c ? G6.pts(c) : guess) - cost(x, i)));
  if (v.phase === 'draw') return [{ type: v.top && gain(v.top) > (level === 'easy' ? 4 : 1.5) ? 'discard' : 'stock' }, { type: 'stock' }];
  const x = v.holding;
  const swaps = grid.map((c, i) => ({ i, g: (c ? G6.pts(c) : guess) - cost(x, i) })).sort((a, b) => b.g - a.g);
  const out = [];
  if (level === 'easy') swaps.sort(() => Math.random() - 0.5);
  // Don't finish the grid while behind unless it's good.
  const last = hidden.length === 1;
  // Keep the hole moving: once the hole has gone a while, prefer turning up a hidden card.
  if (v.fromStock && hidden.length && (v.moveNo % 7 === 0) && swaps[0].g < 3) out.push({ type: 'toss', index: hidden[0] });
  if (swaps[0].g > 0.5 && !(last && hidden[0] === swaps[0].i && level === 'hard' && G6.handScore(grid.map((c, i) => (i === swaps[0].i ? x : c || x))) > 12)) out.push({ type: 'swap', index: swaps[0].i });
  if (v.fromStock) for (const i of hidden) out.push({ type: 'toss', index: i });
  for (const s of swaps) out.push({ type: 'swap', index: s.i });
  return out;
};

// ---------- Cheat ----------
// Plays the real cards when it has them; otherwise bluffs with its least useful cards. Calls when the
// claim is unlikely (it holds some of that rank itself) or when someone is about to go out.
const CH = require('../games/cards/cheat');
B.cheat = (v, me, level) => {
  const out = [];
  if (v.claim && v.claim.by !== me) {
    const mine = v.hand.filter((c) => c.r === v.claim.rank).length;
    const impossible = mine + v.claim.count > 4;
    const goingOut = v.handCounts[v.claim.by] === 0;
    const odds = level === 'easy' ? 0.12 : level === 'medium' ? 0.08 : (mine >= 2 ? 0.5 : 0.05);
    if (impossible || (level !== 'easy' && goingOut) || Math.random() < odds) out.push({ type: 'call' });
  }
  const real = v.hand.filter((c) => c.r === v.need);
  if (real.length) out.push({ type: 'play', cardIds: real.slice(0, 4).map((c) => c.id) });
  else {
    // Bluff: the card whose rank comes up last in the order.
    const order = CH.ORDER; const idx = order.indexOf(v.need);
    const far = (c) => (order.indexOf(c.r) - idx + 13) % 13;
    const pick = [...v.hand].sort((a, b) => far(b) - far(a)).slice(0, level === 'easy' ? 1 + Math.floor(Math.random() * 2) : 1);
    out.push({ type: 'play', cardIds: pick.map((c) => c.id) });
  }
  out.push({ type: 'play', cardIds: [v.hand[0].id] });
  return out;
};

// ---------- President ----------
const PR = require('../games/cards/president');
B.president = (v, me, level) => {
  const groups = new Map(); for (const c of v.hand) { if (!groups.has(c.r)) groups.set(c.r, []); groups.get(c.r).push(c); }
  const sets = [...groups.values()].sort((a, b) => PR.RANK(a[0].r) - PR.RANK(b[0].r));
  if (!v.table) {
    // Lead low; get rid of the biggest low set.
    const low = level === 'easy' ? sets[Math.floor(Math.random() * sets.length)] : sets[0];
    return [{ type: 'play', cardIds: low.map((c) => c.id) }, ...sets.map((g) => ({ type: 'play', cardIds: g.map((c) => c.id) }))];
  }
  const out = [];
  for (const g of sets) if (g.length >= v.table.count && PR.RANK(g[0].r) > PR.RANK(v.table.rank)) {
    // Don't break up bigger sets or burn 2s early on Hard, unless nearly out.
    if (level === 'hard' && g[0].r === 2 && v.hand.length > 4 && Math.random() < 0.7) continue;
    if (level === 'hard' && g.length > v.table.count && v.hand.length > 5) continue;
    out.push({ type: 'play', cardIds: g.slice(0, v.table.count).map((c) => c.id) });
  }
  out.push({ type: 'pass' });
  return out;
};

// ---------- Sevens ----------
B.sevens = (v, me, level) => {
  const can = v.hand.filter((c) => v.playable.includes(c.id));
  if (!can.length) return [{ type: 'pass' }];
  // Hard: play cards that open up the most of your own later cards (by suit), and hold 7s that only help others.
  const val = (c) => { if (level === 'easy') return Math.random(); const mine = v.hand.filter((x) => x.s === c.s).length; return mine * 2 - (c.r === 7 ? 1 : 0) + Math.random() * 0.1; };
  return can.sort((a, b) => val(b) - val(a)).map((c) => ({ type: 'play', cardId: c.id }));
};

// ---------- Concentration ----------
// Memory by level: Hard remembers every card it has seen, Medium most, Easy a few.
const CO = require('../games/cards/concentration');
B.concentration = (v, me, level) => {
  const keep = { easy: 0.25, medium: 0.7, hard: 1 }[level] || 0.7;
  const known = new Map();
  for (const s of v.seen) if (v.taken[s.i] === null && (Math.random() < keep || s === v.seen[v.seen.length - 1])) known.set(s.i, s.card);
  const open = v.taken.map((t, i) => (t === null ? i : -1)).filter((i) => i >= 0);
  const upNow = v.up.map((u) => u.i);
  if (v.up.length === 1) {
    const first = v.up[0];
    for (const [i, c] of known) if (i !== first.i && CO.pair(c, first.card)) return [{ type: 'flip', index: i }];
    const unknown = open.filter((i) => !known.has(i) && i !== first.i);
    return [...unknown.sort(() => Math.random() - 0.5), ...open.filter((i) => i !== first.i)].map((i) => ({ type: 'flip', index: i }));
  }
  const ks = [...known.entries()];
  for (let a = 0; a < ks.length; a++) for (let b = a + 1; b < ks.length; b++) if (CO.pair(ks[a][1], ks[b][1])) return [{ type: 'flip', index: ks[a][0] }];
  const unknown = open.filter((i) => !known.has(i) && !upNow.includes(i));
  return [...unknown.sort(() => Math.random() - 0.5), ...open].map((i) => ({ type: 'flip', index: i }));
};

// ---------- Kings in the Corners ----------
B['kings-in-the-corners'] = (v, me, level) => {
  const out = [];
  const tops = v.piles.map((pl) => pl[pl.length - 1]);
  // Kings to empty corners first, then cards that build, highest first.
  const plays = [];
  for (const c of v.hand) for (const to of v.targets[c.id] || []) { if (to < 4 && !v.piles[to].length && level !== 'easy') continue; plays.push({ c, to, val: (c.r === 13 && to >= 4 ? 100 : 0) + c.r + (v.piles[to].length ? 10 : 0) }); }
  if (level === 'easy') plays.sort(() => Math.random() - 0.5); else plays.sort((a, b) => b.val - a.val);
  for (const x of plays) out.push({ type: 'play', cardId: x.c.id, to: x.to });
  // Merge side piles to open space.
  const red = (c) => c.s === 'H' || c.s === 'D';
  for (let a = 0; a < 4; a++) for (let b = 0; b < 8; b++) { if (a === b || !v.piles[a].length || !v.piles[b].length) continue; const bot = v.piles[a][0]; const t = tops[b]; if (bot.r === t.r - 1 && red(bot) !== red(t)) out.push({ type: 'shift', from: a, to: b }); }
  // Fill an empty side with the highest card.
  const empty = [0, 1, 2, 3].find((i) => !v.piles[i].length);
  if (empty !== undefined && v.hand.length) { const hi = [...v.hand].sort((a, b) => b.r - a.r)[0]; out.push({ type: 'play', cardId: hi.id, to: empty }); }
  out.push({ type: 'end' });
  return out;
};

// ---------- Durak ----------
const DU = require('../games/cards/durak');
B.durak = (v, me, level) => {
  const s = { trump: v.trump };
  const cost = (c) => c.r + (c.s === v.trump ? 20 : 0);
  if (v.phase === 'attack') {
    const ranks = new Set(v.table.flatMap((t) => [t.att.r, t.def && t.def.r].filter(Boolean)));
    const can = v.table.length ? v.hand.filter((c) => ranks.has(c.r)) : v.hand;
    const sorted = [...can].sort((a, b) => cost(a) - cost(b));
    const out = [];
    // Hard doesn't throw trumps into an attack early.
    for (const c of sorted) if (!(v.table.length && level === 'hard' && c.s === v.trump && v.deckCount > 4)) out.push({ type: 'attack', cardId: c.id });
    if (level === 'easy') out.sort(() => Math.random() - 0.5);
    if (v.table.length) out.unshift(...(level === 'easy' && Math.random() < 0.5 ? [{ type: 'done' }] : []));
    if (v.table.length) out.push({ type: 'done' });
    return out;
  }
  const t = v.table.find((x) => !x.def);
  const beaters = v.hand.filter((c) => DU.beats(s, c, t.att)).sort((a, b) => cost(a) - cost(b));
  const out = beaters.map((c) => ({ type: 'defend', cardId: c.id }));
  // Hard takes rather than burn a high trump on a cheap early attack.
  if (level === 'hard' && beaters.length && beaters[0].s === v.trump && beaters[0].r >= 12 && v.deckCount > 10 && v.table.length === 1) out.unshift({ type: 'take' });
  out.push({ type: 'take' });
  return out;
};

// ---------- Spite and Malice ----------
const SM = require('../games/cards/spite-and-malice');
B['spite-and-malice'] = (v, me, level) => {
  const pay = v.payoff[me].top;
  const out = [];
  const piles = v.builds.map((b) => ({ need: b.need }));
  if (pay) piles.forEach((b, i) => { if (pay.r === 13 || pay.r === b.need) out.push({ type: 'build', from: { payoff: true }, to: i }); });
  // Cards that move a pile toward the pay-off card (or any non-king that fits).
  const srcs = [...v.hand.map((c) => ({ c, from: { hand: c.id } })), ...v.discards[me].map((pl, i) => pl.length && { c: pl[pl.length - 1], from: { discard: i } }).filter(Boolean)];
  const want = pay ? pay.r : 99;
  const scored = [];
  for (const x of srcs) piles.forEach((b, i) => { if (x.c.r !== 13 && x.c.r === b.need) scored.push({ m: { type: 'build', from: x.from, to: i }, val: (b.need < want ? 10 - (want - b.need) : 0) + (x.from.discard !== undefined ? 3 : 0) + (x.from.hand !== undefined ? 2 : 0) }); });
  // Kings only when they land the pay-off card next.
  for (const x of srcs) if (x.c.r === 13 && pay) piles.forEach((b, i) => { if (pay.r === b.need + 1 && level !== 'easy') scored.push({ m: { type: 'build', from: x.from, to: i }, val: 20 }); });
  scored.sort((a, b) => b.val - a.val);
  if (level === 'easy') scored.sort(() => Math.random() - 0.5);
  out.push(...scored.filter((x) => level === 'easy' || x.val > -3).map((x) => x.m));
  // Discard: highest card onto a pile it continues downward, or an empty pile.
  const hand = [...v.hand].filter((c) => c.r !== 13).sort((a, b) => b.r - a.r);
  const pickCard = hand[0] || v.hand[0];
  if (pickCard) {
    const ds = v.discards[me];
    let to = ds.findIndex((pl) => pl.length && (pl[pl.length - 1].r === pickCard.r + 1 || pl[pl.length - 1].r === pickCard.r));
    if (to < 0) to = ds.findIndex((pl) => !pl.length);
    if (to < 0) to = 0;
    out.push({ type: 'discard', cardId: pickCard.id, to });
    for (const c of v.hand) for (let i = 0; i < 4; i++) out.push({ type: 'discard', cardId: c.id, to: i });
  } else out.push({ type: 'end' });
  return out;
};

module.exports = Object.fromEntries(Object.entries(B).map(([k, f]) => [k, { choose: f }]));
