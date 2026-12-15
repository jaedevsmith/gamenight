'use strict';
// Riichi Mahjong (Japanese), 4 players, played as the East round (or a single hand). 136 tiles: man (m),
// pin (p), sou (s) 1-9 and honors z1-z7 (East, South, West, North, white, green, red dragons).
// A win needs four sets and a pair (or seven pairs) AND at least one yaku. Call chi (from the player
// before you), pon or kan on discards, or ron to win on one. Declare riichi with a closed ready hand for
// 1,000 points. Scoring is simplified: fu is fixed (30; 25 for seven pairs, 20 for a pinfu self-draw).
const crypto = require('crypto');
const ri = (n) => crypto.randomInt(n);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = ri(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const KINDS = [...['m', 'p', 's'].flatMap((s) => [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `${s}${n}`)), ...[1, 2, 3, 4, 5, 6, 7].map((n) => `z${n}`)];
const WINDS = ['East', 'South', 'West', 'North'];
const honor = (t) => t[0] === 'z'; const num = (t) => Number(t[1]); const term = (t) => honor(t) || num(t) === 1 || num(t) === 9;
const order = (t) => KINDS.indexOf(t); const sortT = (h) => h.slice().sort((a, b) => order(a) - order(b));
const countOf = (h) => { const c = {}; for (const t of h) c[t] = (c[t] || 0) + 1; return c; };
const doraOf = (ind) => (honor(ind) ? (num(ind) <= 4 ? `z${num(ind) % 4 + 1}` : `z${(num(ind) - 5 + 1) % 3 + 5}`) : `${ind[0]}${num(ind) % 9 + 1}`);

// Every way to split concealed tiles into sets (and one pair when asked).
function decompose(c, needPair, acc, out) {
  const k = KINDS.find((t) => c[t] > 0);
  if (!k) { if (!needPair) out.push(acc.slice()); return; }
  if (needPair && c[k] >= 2) { c[k] -= 2; acc.push({ kind: 'pair', t: k }); decompose(c, false, acc, out); acc.pop(); c[k] += 2; }
  if (c[k] >= 3) { c[k] -= 3; acc.push({ kind: 'pon', t: k }); decompose(c, needPair, acc, out); acc.pop(); c[k] += 3; }
  if (!honor(k) && num(k) <= 7) { const k2 = `${k[0]}${num(k) + 1}`; const k3 = `${k[0]}${num(k) + 2}`; if (c[k2] > 0 && c[k3] > 0) { c[k]--; c[k2]--; c[k3]--; acc.push({ kind: 'chi', t: k }); decompose(c, needPair, acc, out); acc.pop(); c[k]++; c[k2]++; c[k3]++; } }
}
function shapes(hand, melds) {
  if (hand.length + melds.length * 3 !== 14) return [];
  const out = []; decompose(countOf(hand), true, [], out);
  const res = out.map((d) => ({ sets: [...d, ...melds.map((m) => ({ kind: m.kind === 'kan' ? 'pon' : m.kind, t: m.t, open: !m.closed }))], seven: false }));
  if (!melds.length) { const c = countOf(hand); if (Object.keys(c).length === 7 && Object.values(c).every((n) => n === 2)) res.push({ sets: Object.keys(c).map((t) => ({ kind: 'pair', t })), seven: true }); }
  return res;
}
// Yaku for one decomposition. ctx: { closed, riichi, tsumo, seat, all (every tile), dora }
function yaku(sh, x) {
  const y = []; const sets = sh.sets; const runs = sets.filter((s) => s.kind === 'chi'); const pons = sets.filter((s) => s.kind === 'pon'); const pair = sets.find((s) => s.kind === 'pair');
  const add = (name, han) => y.push([name, han]);
  if (x.riichi) add('Riichi', 1);
  if (x.closed && x.tsumo) add('Menzen tsumo', 1);
  if (x.all.every((t) => !term(t))) add('Tanyao', 1);
  const yakuhai = (t) => t === 'z5' || t === 'z6' || t === 'z7' || t === 'z1' || t === `z${x.seat + 1}`;
  for (const p of pons) { if (['z5', 'z6', 'z7'].includes(p.t)) add('Dragon', 1); if (p.t === 'z1') add('Round wind', 1); if (p.t === `z${x.seat + 1}`) add('Seat wind', 1); }
  if (sh.seven) add('Seven pairs', 2);
  else {
    if (x.closed && runs.length === 4 && pair && !yakuhai(pair.t)) add('Pinfu', 1);
    if (x.closed && runs.some((r, i) => runs.some((q, j) => j > i && q.t === r.t))) add('Iipeikou', 1);
    if (pons.length === 4) add('Toitoi', 2);
    for (let n = 1; n <= 7; n++) if (['m', 'p', 's'].every((s) => runs.some((r) => r.t === `${s}${n}`))) add('Sanshoku', x.closed ? 2 : 1);
    for (const s of ['m', 'p', 's']) if ([1, 4, 7].every((n) => runs.some((r) => r.t === `${s}${n}`))) add('Ittsu', x.closed ? 2 : 1);
  }
  const suits = new Set(x.all.filter((t) => !honor(t)).map((t) => t[0]));
  if (suits.size === 1 && x.all.some(honor)) add('Half flush', x.closed ? 3 : 2);
  if (suits.size === 1 && !x.all.some(honor)) add('Full flush', x.closed ? 6 : 5);
  if (!y.length) return null;
  const dora = x.all.filter((t) => x.dora.includes(t)).length;
  if (dora) y.push(['Dora', dora]);
  const han = y.reduce((n, [, h]) => n + h, 0);
  const fu = sh.seven ? 25 : y.some(([n]) => n === 'Pinfu') && x.tsumo ? 20 : 30;
  return { yaku: y, han, fu };
}
function basic(han, fu) { if (han >= 13) return 8000; if (han >= 11) return 6000; if (han >= 8) return 4000; if (han >= 6) return 3000; const b = fu * 2 ** (han + 2); return han >= 5 || b > 2000 ? 2000 : b; }
const up100 = (n) => Math.ceil(n / 100) * 100;

const ROUNDS = ['East round', 'One hand'];
const options = [{ id: 'length', label: 'Length', choices: ROUNDS, default: 'East round' }];
function create(players, opts = {}) {
  if (players.length !== 4) throw new Error('Riichi Mahjong is for 4 players (add Claudes to fill the table).');
  const length = ROUNDS.includes((opts.rules || {}).length) ? opts.rules.length : ROUNDS[0];
  const s = { type: 'riichi-mahjong', players: [...players], rules: { length }, points: Object.fromEntries(players.map((p) => [p, 25000])), dealer: 0, hand: 1, honba: 0, sticks: 0, status: 'active', winners: [], moveNo: 0, results: [], log: [] };
  deal(s); return s;
}
function deal(s) {
  const wall = shuffle(KINDS.flatMap((t) => [t, t, t, t]));
  s.dead = wall.splice(0, 14); s.wall = wall; s.doraInd = [s.dead[4]];
  s.ps = Object.fromEntries(s.players.map((p) => [p, { hand: s.wall.splice(0, 13), melds: [], discards: [], riichi: false, ippatsu: false }]));
  s.turn = s.dealer; s.ps[s.players[s.dealer]].hand.push(s.wall.pop()); s.drawn = s.ps[s.players[s.dealer]].hand[13]; s.phase = 'turn'; s.claim = null; s.lastWin = null;
  s.log.push(`Hand ${s.hand}: ${s.players[s.dealer]} deals.`);
}
const seatOf = (s, p) => (s.players.indexOf(p) - s.dealer + 4) % 4;
const cur = (s) => s.players[s.turn];
function waitingOn(s) { if (s.status !== 'active') return []; if (s.phase === 'claim') return s.claim.waiting; if (s.phase === 'next') return s.players.filter((p) => !s.ready.includes(p)); return [cur(s)]; }
const currentPlayer = (s) => waitingOn(s)[0] || null;
const say = (s, t) => { s.log.push(t); if (s.log.length > 40) s.log.shift(); };
function bestWin(s, p, extra, tsumo) {
  const pl = s.ps[p]; const hand = extra ? [...pl.hand, extra] : pl.hand;
  const closed = pl.melds.every((m) => m.closed); const all = [...hand, ...pl.melds.flatMap((m) => Array(m.kind === 'chi' ? 1 : m.kind === 'kan' ? 4 : 3).fill(m.t).map((t, i) => (m.kind === 'chi' ? `${t[0]}${num(t) + i}` : t)))];
  const allTiles = [...hand, ...pl.melds.flatMap((m) => (m.kind === 'chi' ? [0, 1, 2].map((i) => `${m.t[0]}${num(m.t) + i}`) : Array(m.kind === 'kan' ? 4 : 3).fill(m.t)))];
  void all;
  const x = { closed, riichi: pl.riichi, tsumo, seat: seatOf(s, p), all: allTiles, dora: s.doraInd.map(doraOf) };
  let best = null; for (const sh of shapes(hand, pl.melds)) { const r = yaku(sh, x); if (r && (!best || basic(r.han, r.fu) > basic(best.han, best.fu))) best = r; }
  return best;
}
function waits(s, p) { const pl = s.ps[p]; return KINDS.filter((t) => shapes([...pl.hand, t], pl.melds).length); }
function furiten(s, p) { const w = waits(s, p); return s.ps[p].discards.some((t) => w.includes(t)); }
function settle(s, winner, from, r) {
  const dealerWins = s.players.indexOf(winner) === s.dealer; const b = basic(r.han, r.fu); let total = 0;
  if (from) { const amt = up100(b * (dealerWins ? 6 : 4)) + s.honba * 300; s.points[from] -= amt; total = amt; }
  else for (const q of s.players) { if (q === winner) continue; const amt = up100(b * (dealerWins || s.players.indexOf(q) === s.dealer ? 2 : 1)) + s.honba * 100; s.points[q] -= amt; total += amt; }
  s.points[winner] += total + s.sticks * 1000; s.sticks = 0;
  s.lastWin = { winner, from: from || null, yaku: r.yaku, han: r.han, fu: r.fu, points: total, hand: sortT(s.ps[winner].hand) };
  say(s, `${winner} wins ${from ? `on ${from}'s discard` : 'by self-draw'}: ${r.yaku.map(([n, h]) => `${n} ${h}`).join(', ')} — ${r.han} han, ${total} points.`);
  endHand(s, dealerWins);
}
function endHand(s, dealerKeeps) {
  s.results.push(s.lastWin || { draw: true });
  const bust = s.players.some((p) => s.points[p] < 0);
  const last = s.rules.length === 'One hand' || bust || (!dealerKeeps && s.dealer === 3);
  if (last) { s.status = 'finished'; const top = Math.max(...s.players.map((p) => s.points[p])); s.winners = s.players.filter((p) => s.points[p] === top); say(s, `Game over: ${s.players.map((p) => `${p} ${s.points[p]}`).join(', ')}.`); return; }
  if (dealerKeeps) s.honba++; else { s.dealer++; s.honba = s.lastWin ? 0 : s.honba + 1; }
  s.hand++; s.phase = 'next'; s.ready = s.players.filter((p) => /^Claude|🤖/.test(p) && false);
}
function exhaust(s) {
  const ten = s.players.filter((p) => waits(s, p).length); const noten = s.players.filter((p) => !ten.includes(p));
  if (ten.length && noten.length) { for (const p of ten) s.points[p] += 3000 / ten.length; for (const p of noten) s.points[p] -= 3000 / noten.length; }
  say(s, `The wall runs out. Ready: ${ten.join(', ') || 'nobody'}.`); s.lastWin = null; s.lastDraw = { tenpai: ten };
  endHand(s, ten.includes(s.players[s.dealer]));
}
function draw(s, i) { if (!s.wall.length) return exhaust(s); s.turn = i; const t = s.wall.pop(); s.ps[cur(s)].hand.push(t); s.drawn = t; s.phase = 'turn'; }
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (!waitingOn(s).includes(p)) throw new Error('Not your move.');
  const pl = s.ps[p]; s.moveNo++;
  if (s.phase === 'next') { if (a.type !== 'ready') throw new Error('Tap to start the next hand.'); s.ready.push(p); if (s.ready.length === 4) deal(s); return; }
  if (s.phase === 'claim') {
    const c = s.claim; const opts = c.options[p];
    if (a.type === 'pass') c.waiting = c.waiting.filter((q) => q !== p);
    else if (opts.some((o) => o.type === a.type && (a.type !== 'chi' || o.start === a.start))) { c.calls[p] = a; c.waiting = c.waiting.filter((q) => q !== p); }
    else throw new Error('You can\'t do that.');
    if (c.waiting.length) return;
    s.claim = null; const t = c.tile;
    const ron = Object.keys(c.calls).filter((q) => c.calls[q].type === 'ron').sort((a1, b1) => ((s.players.indexOf(a1) - s.players.indexOf(c.from) + 4) % 4) - ((s.players.indexOf(b1) - s.players.indexOf(c.from) + 4) % 4))[0];
    if (ron) { s.ps[ron].hand.push(t); s.ps[c.from].discards.pop(); return settle(s, ron, c.from, bestWin(s, ron, null, false)); }
    const pk = Object.keys(c.calls).find((q) => ['pon', 'kan'].includes(c.calls[q].type)) || Object.keys(c.calls).find((q) => c.calls[q].type === 'chi');
    if (pk) {
      const call = c.calls[pk]; const cp = s.ps[pk]; s.ps[c.from].discards.pop(); for (const q of s.players) s.ps[q].ippatsu = false;
      if (call.type === 'chi') { const st = call.start; for (let k = 0; k < 3; k++) { const x = `${st[0]}${num(st) + k}`; if (x !== t) cp.hand.splice(cp.hand.indexOf(x), 1); } cp.melds.push({ kind: 'chi', t: st }); }
      else { const n = call.type === 'kan' ? 3 : 2; for (let k = 0; k < n; k++) cp.hand.splice(cp.hand.indexOf(t), 1); cp.melds.push({ kind: call.type, t }); }
      say(s, `${pk} calls ${call.type} on ${t}.`); s.turn = s.players.indexOf(pk);
      if (call.type === 'kan') { const d = s.dead.pop(); cp.hand.push(d); s.drawn = d; s.doraInd.push(s.dead[4 - s.doraInd.length] || s.dead[0]); } else s.drawn = null;
      s.phase = 'turn'; return;
    }
    return draw(s, (s.players.indexOf(c.from) + 1) % 4);
  }
  // Your turn.
  if (a.type === 'tsumo') { const r = bestWin(s, p, null, true); if (!r) throw new Error('No winning hand with a yaku.'); return settle(s, p, null, r); }
  if (a.type === 'kan') {
    const t = String(a.tile); const c = countOf(pl.hand);
    if (c[t] === 4) { pl.hand = pl.hand.filter((x) => x !== t); pl.melds.push({ kind: 'kan', t, closed: true }); }
    else { const m = pl.melds.find((x) => x.kind === 'pon' && x.t === t); if (!m || !c[t]) throw new Error('No kan there.'); pl.hand.splice(pl.hand.indexOf(t), 1); m.kind = 'kan'; }
    if (pl.riichi) throw new Error('No kan after riichi here.');
    const d = s.dead.pop(); pl.hand.push(d); s.drawn = d; s.doraInd.push(s.dead[4 - s.doraInd.length] || s.dead[0]); say(s, `${p} declares a kan.`); return;
  }
  if (a.type !== 'discard') throw new Error('Discard a tile.');
  const t = String(a.tile); const i = pl.hand.lastIndexOf(t); if (i < 0) throw new Error('You don\'t have that tile.');
  if (pl.riichi && t !== s.drawn) throw new Error('After riichi you discard what you draw.');
  if (a.riichi) {
    if (pl.riichi || !pl.melds.every((m) => m.closed) || s.points[p] < 1000 || s.wall.length < 4) throw new Error('Riichi needs a closed hand, 1,000 points and a few tiles left.');
    const rest = pl.hand.slice(); rest.splice(i, 1); if (!KINDS.some((k) => shapes([...rest, k], pl.melds).length)) throw new Error('That discard doesn\'t leave you ready.');
    pl.riichi = true; pl.ippatsu = true; s.points[p] -= 1000; s.sticks++; say(s, `${p} declares riichi!`);
  } else pl.ippatsu = false;
  pl.hand.splice(i, 1); pl.discards.push(t); s.drawn = null;
  const options = {};
  for (const q of s.players) {
    if (q === p) continue; const qp = s.ps[q]; const o = []; const n = qp.hand.filter((x) => x === t).length;
    if (bestWin(s, q, t, false) && !furiten(s, q)) o.push({ type: 'ron' });
    if (!qp.riichi && s.wall.length) {
      if (n >= 2) o.push({ type: 'pon' }); if (n >= 3) o.push({ type: 'kan' });
      if ((s.players.indexOf(q) - s.players.indexOf(p) + 4) % 4 === 1 && !honor(t)) for (const st of [num(t) - 2, num(t) - 1, num(t)]) { if (st < 1 || st > 7) continue; const need = [0, 1, 2].map((k) => `${t[0]}${st + k}`).filter((x) => x !== t); if (need.every((x) => qp.hand.includes(x))) o.push({ type: 'chi', start: `${t[0]}${st}` }); }
    }
    if (o.length) options[q] = o;
  }
  if (Object.keys(options).length) { s.claim = { tile: t, from: p, options, waiting: Object.keys(options), calls: {} }; s.phase = 'claim'; return; }
  return draw(s, (s.players.indexOf(p) + 1) % 4);
}
function view(s, p) {
  const me = s.players.includes(p) ? p : null; const pl = me && s.ps[me]; const myTurn = me && s.phase === 'turn' && cur(s) === me; const over = s.status !== 'active';
  const riichiOk = myTurn && !pl.riichi && pl.melds.every((m) => m.closed) && s.points[me] >= 1000 && s.wall.length >= 4 ? [...new Set(pl.hand)].filter((t) => { const rest = pl.hand.slice(); rest.splice(rest.indexOf(t), 1); return KINDS.some((k) => shapes([...rest, k], pl.melds).length); }) : [];
  return {
    type: 'riichi-mahjong', players: s.players, turn: currentPlayer(s), current: cur(s), phase: s.phase, status: s.status, winners: s.winners, moveNo: s.moveNo, rules: s.rules,
    hand: me ? sortT(pl.hand) : [], drawn: myTurn ? s.drawn : null, riichi: me ? pl.riichi : false, canTsumo: !!(myTurn && bestWin(s, me, null, true)), riichiOk,
    kans: myTurn && !pl.riichi ? [...new Set(pl.hand)].filter((t) => pl.hand.filter((x) => x === t).length === 4 || pl.melds.some((m) => m.kind === 'pon' && m.t === t)) : [],
    claim: s.claim ? { tile: s.claim.tile, from: s.claim.from, mine: me && s.claim.waiting.includes(me) ? s.claim.options[me] : [] } : null,
    wall: s.wall.length, dora: s.doraInd, hand_no: s.hand, dealer: s.players[s.dealer], honba: s.honba, sticks: s.sticks, ready: s.phase === 'next' ? s.ready : null,
    lastWin: s.lastWin, lastDraw: s.phase === 'next' && !s.lastWin ? s.lastDraw : null,
    seats: Object.fromEntries(s.players.map((q) => { const x = s.ps[q]; return [q, { wind: WINDS[seatOf(s, q)], points: s.points[q], melds: x.melds, discards: x.discards, count: x.hand.length, riichi: x.riichi, hand: over || s.phase === 'next' ? sortT(x.hand) : null }]; })),
    log: s.log.slice(-10),
  };
}
module.exports = {
  name: 'Riichi Mahjong', minPlayers: 4, maxPlayers: 4, options, create, move, view, waitingOn, currentPlayer,
  summary: (s) => (s.status === 'finished' ? `${s.winners.join(' and ')} finished on top.` : `East ${s.dealer + 1}: ${s.wall.length} tiles left.`),
  turnMessage: () => 'Your move in Riichi Mahjong.',
  finalScores: (s) => ({ scores: { ...s.points }, lowWins: false }),
  KINDS, shapes, countOf, honor, num, term, doraOf, bestWinFor: bestWin, waits,
};
