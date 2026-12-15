'use strict';
// Catan, 3-4 players (2 works too), the base game on a random board. Setup: everyone places a settlement
// and road, then again in reverse order (the second settlement pays its resources). A turn: roll for
// production (a 7 moves the robber: anyone holding more than 7 cards discards half, then the roller
// steals), then trade with the bank (4:1, or better at your ports), build, and play one development card.
// First to 10 victory points wins. Trading between players isn't included.
const crypto = require('crypto');
const ri = (n) => crypto.randomInt(n);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = ri(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const RES = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
const COST = { road: { wood: 1, brick: 1 }, settlement: { wood: 1, brick: 1, sheep: 1, wheat: 1 }, city: { wheat: 2, ore: 3 }, dev: { sheep: 1, wheat: 1, ore: 1 } };
const PIPS = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };

// ---- geometry: 19 hexes (axial, radius 2), their 54 corners and 72 sides ----
const HEX = []; for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) if (Math.abs(q + r) <= 2) HEX.push({ q, r, x: Math.sqrt(3) * (q + r / 2), y: 1.5 * r });
const V = []; const vKey = new Map(); const E = []; const eKey = new Map();
const HV = HEX.map((h) => { const ids = []; for (let k = 0; k < 6; k++) { const a = Math.PI / 180 * (60 * k - 30); const x = +(h.x + Math.cos(a)).toFixed(3); const y = +(h.y + Math.sin(a)).toFixed(3); const key = `${Math.round(x * 100)},${Math.round(y * 100)}`; if (!vKey.has(key)) { vKey.set(key, V.length); V.push({ x, y, hexes: [], adj: [], edges: [] }); } const id = vKey.get(key); V[id].hexes.push(HEX.indexOf(h)); ids.push(id); } return ids; });
HV.forEach((ids) => { for (let k = 0; k < 6; k++) { const a = ids[k]; const b = ids[(k + 1) % 6]; const key = a < b ? `${a}-${b}` : `${b}-${a}`; if (!eKey.has(key)) { eKey.set(key, E.length); E.push({ a: Math.min(a, b), b: Math.max(a, b) }); V[a].adj.push(b); V[b].adj.push(a); V[a].edges.push(E.length - 1); V[b].edges.push(E.length - 1); } } });
// Ports on 9 coastal edges, spaced around the rim.
const coast = E.map((e, i) => i).filter((i) => { const e = E[i]; const shared = V[e.a].hexes.filter((h) => V[e.b].hexes.includes(h)); return shared.length === 1; })
  .sort((i, j) => { const ang = (k) => Math.atan2((V[E[k].a].y + V[E[k].b].y) / 2, (V[E[k].a].x + V[E[k].b].x) / 2); return ang(i) - ang(j); });
const PORT_EDGES = [0, 3, 7, 10, 13, 17, 20, 23, 27].map((k) => coast[k % coast.length]);

function create(players) {
  if (players.length < 2 || players.length > 4) throw new Error('Catan is for 2 to 4 players.');
  const tiles = shuffle(['wood', 'wood', 'wood', 'wood', 'sheep', 'sheep', 'sheep', 'sheep', 'wheat', 'wheat', 'wheat', 'wheat', 'brick', 'brick', 'brick', 'ore', 'ore', 'ore', 'desert']);
  let nums; for (;;) { nums = shuffle([2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12]); const t = []; let k = 0; for (const x of tiles) t.push(x === 'desert' ? 0 : nums[k++]);
    // No 6 or 8 next to another 6 or 8.
    const red = HEX.map((h, i) => i).filter((i) => t[i] === 6 || t[i] === 8); if (red.every((i) => red.every((j) => i === j || Math.abs(HEX[i].q - HEX[j].q) + Math.abs(HEX[i].r - HEX[j].r) + Math.abs(HEX[i].q + HEX[i].r - HEX[j].q - HEX[j].r) > 2))) { nums = t; break; } }
  const ports = shuffle(['any', 'any', 'any', 'any', ...RES]).map((kind, k) => ({ kind, edge: PORT_EDGES[k] }));
  const order = [...players, ...players.slice().reverse()];
  return {
    type: 'catan', players: [...players], hexes: HEX.map((h, i) => ({ res: tiles[i], num: nums[i] })), robber: tiles.indexOf('desert'), ports,
    bld: {}, roads: {}, ps: Object.fromEntries(players.map((p) => [p, { res: Object.fromEntries(RES.map((r) => [r, 0])), dev: [], newDev: [], knights: 0, vpCards: 0, played: false }])),
    devDeck: shuffle([...Array(14).fill('knight'), ...Array(5).fill('vp'), ...Array(2).fill('roads'), ...Array(2).fill('plenty'), ...Array(2).fill('monopoly')]),
    setup: order, setupStep: 0, phase: 'setup-settlement', turn: 0, dice: null, discard: null, free: 0, longest: null, army: null, status: 'active', winners: [], moveNo: 0, log: [`${players[0]} places first.`],
  };
}
const cur = (s) => (s.phase.startsWith('setup') ? s.setup[s.setupStep] : s.players[s.turn]);
function waitingOn(s) { if (s.status !== 'active') return []; if (s.phase === 'discard') return Object.keys(s.discard); return [cur(s)]; }
const currentPlayer = (s) => waitingOn(s)[0] || null;
const say = (s, t) => { s.log.push(t); if (s.log.length > 30) s.log.shift(); };
const total = (r) => Object.values(r).reduce((a, b) => a + b, 0);
const canPay = (pl, c) => Object.entries(c).every(([k, n]) => pl.res[k] >= n);
const pay = (pl, c) => { for (const [k, n] of Object.entries(c)) pl.res[k] -= n; };
const distanceOk = (s, v) => s.bld[v] === undefined && V[v].adj.every((u) => s.bld[u] === undefined);
const touchesRoad = (s, p, v) => V[v].edges.some((e) => s.roads[e] === p);
function roadOk(s, p, e) {
  if (s.roads[e] !== undefined) return false; const { a, b } = E[e];
  const end = (v) => (s.bld[v] && s.bld[v].p === p) || ((!s.bld[v] || s.bld[v].p === p) && V[v].edges.some((x) => x !== e && s.roads[x] === p));
  return end(a) || end(b);
}
function rate(s, p, r) { let best = 4; for (const port of s.ports) { const { a, b } = E[port.edge]; if ([a, b].some((v) => s.bld[v] && s.bld[v].p === p)) best = Math.min(best, port.kind === 'any' ? 3 : port.kind === r ? 2 : 4); } return best; }
function longestRoad(s, p) {
  const mine = Object.keys(s.roads).filter((e) => s.roads[e] === p).map(Number); let best = 0; const used = new Set();
  const dfs = (v, len) => { best = Math.max(best, len); if (len && s.bld[v] && s.bld[v].p !== p) return; for (const e of V[v].edges) { if (used.has(e) || s.roads[e] !== p) continue; used.add(e); const o = E[e].a === v ? E[e].b : E[e].a; dfs(o, len + 1); used.delete(e); } };
  for (const e of mine) { dfs(E[e].a, 0); dfs(E[e].b, 0); }
  return best;
}
function vp(s, p, hidden = true) { let n = 0; for (const b of Object.values(s.bld)) if (b.p === p) n += b.city ? 2 : 1; if (s.longest === p) n += 2; if (s.army === p) n += 2; if (hidden) n += s.ps[p].vpCards; return n; }
function updateAwards(s) {
  const lens = Object.fromEntries(s.players.map((p) => [p, longestRoad(s, p)]));
  const holder = s.longest; const top = Math.max(...Object.values(lens));
  if (top >= 5 && (!holder || lens[holder] < top)) { const leaders = s.players.filter((p) => lens[p] === top); if (!holder || !leaders.includes(holder)) { if (leaders.length === 1) { s.longest = leaders[0]; say(s, `${leaders[0]} takes Longest Road (${top}).`); } else if (holder && lens[holder] < top) s.longest = null; } }
  if (holder && lens[holder] < 5) s.longest = null;
}
function checkWin(s, p) { if (vp(s, p) >= 10) { s.status = 'finished'; s.winners = [p]; say(s, `${p} reaches ${vp(s, p)} points and wins!`); return true; } return false; }
function produce(s, n) {
  s.hexes.forEach((h, i) => { if (h.num !== n || i === s.robber) return; for (const v of HV[i]) { const b = s.bld[v]; if (b) s.ps[b.p].res[h.res] += b.city ? 2 : 1; } });
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (!waitingOn(s).includes(p)) throw new Error('Not your move.');
  const pl = s.ps[p]; s.moveNo++;
  if (s.phase === 'setup-settlement') {
    const v = Number(a.v); if (a.type !== 'settle' || !V[v] || !distanceOk(s, v)) throw new Error('Pick a free corner at least two roads from any other settlement.');
    s.bld[v] = { p, city: false }; s.lastSettle = v;
    if (s.setupStep >= s.players.length) for (const h of V[v].hexes) if (s.hexes[h].res !== 'desert') pl.res[s.hexes[h].res]++;
    s.phase = 'setup-road'; return;
  }
  if (s.phase === 'setup-road') {
    const e = Number(a.e); if (a.type !== 'road' || !E[e] || s.roads[e] !== undefined || (E[e].a !== s.lastSettle && E[e].b !== s.lastSettle)) throw new Error('Place a road next to the settlement you just built.');
    s.roads[e] = p; s.setupStep++;
    if (s.setupStep >= s.setup.length) { s.phase = 'roll'; s.turn = 0; say(s, `Setup done. ${s.players[0]} rolls first.`); } else s.phase = 'setup-settlement';
    return;
  }
  if (s.phase === 'discard') {
    const need = s.discard[p]; const give = a.cards || {}; const n = RES.reduce((t, r) => t + (Number(give[r]) || 0), 0);
    if (a.type !== 'discard' || n !== need || RES.some((r) => (Number(give[r]) || 0) > pl.res[r] || (Number(give[r]) || 0) < 0)) throw new Error(`Discard exactly ${need} cards.`);
    for (const r of RES) pl.res[r] -= Number(give[r]) || 0; delete s.discard[p];
    if (!Object.keys(s.discard).length) { s.discard = null; s.phase = 'robber'; } return;
  }
  if (s.phase === 'robber') {
    const h = Number(a.hex); if (a.type !== 'robber' || !s.hexes[h] || h === s.robber) throw new Error('Move the robber to another hex.');
    s.robber = h; const victims = [...new Set(HV[h].map((v) => s.bld[v] && s.bld[v].p).filter((q) => q && q !== p && total(s.ps[q].res)))];
    let from = a.from && victims.includes(a.from) ? a.from : victims[0];
    if (from) { const pool = RES.flatMap((r) => Array(s.ps[from].res[r]).fill(r)); const r = pool[ri(pool.length)]; s.ps[from].res[r]--; pl.res[r]++; say(s, `${p} moves the robber and steals from ${from}.`); } else say(s, `${p} moves the robber.`);
    s.phase = s.afterRobber || 'main'; s.afterRobber = null; return;
  }
  if (a.type === 'play') {
    if (pl.played) throw new Error('One development card per turn.'); const k = pl.dev.indexOf(a.card); if (k < 0 || a.card === 'vp') throw new Error('You don\'t have that card to play.');
    if (s.phase !== 'roll' && s.phase !== 'main') throw new Error('Not now.');
    pl.dev.splice(k, 1); pl.played = true; say(s, `${p} plays ${{ knight: 'a Knight', roads: 'Road Building', plenty: 'Year of Plenty', monopoly: 'Monopoly' }[a.card]}.`);
    if (a.card === 'knight') { pl.knights++; if (pl.knights >= 3 && (!s.army || s.ps[s.army].knights < pl.knights)) { if (s.army !== p) say(s, `${p} takes Largest Army.`); s.army = p; } s.afterRobber = s.phase; s.phase = 'robber'; return checkWin(s, p) || undefined; }
    if (a.card === 'roads') { s.free = 2; return; }
    if (a.card === 'plenty') { for (const r of [a.r1, a.r2]) if (RES.includes(r)) pl.res[r]++; return; }
    if (a.card === 'monopoly') { const r = a.r1; if (!RES.includes(r)) throw new Error('Name a resource.'); let n = 0; for (const q of s.players) if (q !== p) { n += s.ps[q].res[r]; s.ps[q].res[r] = 0; } pl.res[r] += n; say(s, `${p} collects ${n} ${r}.`); return; }
  }
  if (s.phase === 'roll') {
    if (a.type !== 'roll') throw new Error('Roll the dice (or play a Knight first).');
    const d1 = 1 + ri(6); const d2 = 1 + ri(6); s.dice = [d1, d2]; const n = d1 + d2; say(s, `${p} rolls ${n}.`);
    if (n === 7) {
      const dis = {}; for (const q of s.players) { const t = total(s.ps[q].res); if (t > 7) dis[q] = Math.floor(t / 2); }
      s.afterRobber = 'main'; if (Object.keys(dis).length) { s.discard = dis; s.phase = 'discard'; } else s.phase = 'robber'; return;
    }
    produce(s, n); s.phase = 'main'; return;
  }
  if (s.phase !== 'main') throw new Error('Not now.');
  if (a.type === 'trade') {
    const give = a.give; const get = a.get; if (!RES.includes(give) || !RES.includes(get) || give === get) throw new Error('Pick what to give and what to get.');
    const r = rate(s, p, give); if (pl.res[give] < r) throw new Error(`You need ${r} ${give}.`); pl.res[give] -= r; pl.res[get]++; return;
  }
  if (a.type === 'road') {
    const e = Number(a.e); if (!E[e] || !roadOk(s, p, e)) throw new Error('Roads extend your own roads or buildings.');
    if (Object.values(s.roads).filter((x) => x === p).length >= 15) throw new Error('You\'re out of roads.');
    if (s.free) s.free--; else { if (!canPay(pl, COST.road)) throw new Error('A road costs wood and brick.'); pay(pl, COST.road); }
    s.roads[e] = p; updateAwards(s); checkWin(s, p); return;
  }
  if (a.type === 'settle') {
    const v = Number(a.v); if (!V[v] || !distanceOk(s, v) || !touchesRoad(s, p, v)) throw new Error('Settle on your road, two corners away from any building.');
    if (!canPay(pl, COST.settlement)) throw new Error('A settlement costs wood, brick, sheep and wheat.'); if (Object.values(s.bld).filter((b) => b.p === p && !b.city).length >= 5) throw new Error('You\'re out of settlements.');
    pay(pl, COST.settlement); s.bld[v] = { p, city: false }; say(s, `${p} builds a settlement.`); updateAwards(s); checkWin(s, p); return;
  }
  if (a.type === 'city') {
    const v = Number(a.v); if (!s.bld[v] || s.bld[v].p !== p || s.bld[v].city) throw new Error('Upgrade one of your settlements.');
    if (!canPay(pl, COST.city)) throw new Error('A city costs 2 wheat and 3 ore.'); pay(pl, COST.city); s.bld[v].city = true; say(s, `${p} builds a city.`); checkWin(s, p); return;
  }
  if (a.type === 'buy-dev') {
    if (!s.devDeck.length) throw new Error('No development cards left.'); if (!canPay(pl, COST.dev)) throw new Error('A development card costs sheep, wheat and ore.');
    pay(pl, COST.dev); const c = s.devDeck.pop(); if (c === 'vp') pl.vpCards++; else pl.newDev.push(c); say(s, `${p} buys a development card.`); checkWin(s, p); return;
  }
  if (a.type === 'end') {
    pl.dev.push(...pl.newDev); pl.newDev = []; pl.played = false; s.free = 0;
    s.turn = (s.turn + 1) % s.players.length; s.phase = 'roll'; s.dice = null; return;
  }
  throw new Error('Build, trade, or end your turn.');
}
function view(s, p) {
  const me = s.players.includes(p) ? p : null; const over = s.status !== 'active';
  return {
    type: 'catan', players: s.players, turn: currentPlayer(s), current: cur(s), phase: s.phase, dice: s.dice, status: s.status, winners: s.winners, moveNo: s.moveNo,
    hexes: s.hexes.map((h, i) => ({ ...h, x: HEX[i].x, y: HEX[i].y, corners: HV[i] })), V: V.map((v) => ({ x: v.x, y: v.y, adj: v.adj, edges: v.edges, hexes: v.hexes })), E, robber: s.robber, ports: s.ports, bld: s.bld, roads: s.roads, free: s.free, lastSettle: s.lastSettle,
    res: me ? s.ps[me].res : null, dev: me ? s.ps[me].dev : [], newDev: me ? s.ps[me].newDev : [], vpCards: me ? s.ps[me].vpCards : 0, played: me ? s.ps[me].played : false,
    rates: me ? Object.fromEntries(RES.map((r) => [r, rate(s, me, r)])) : null, discardNeed: s.discard && me ? s.discard[me] || 0 : 0, devLeft: s.devDeck.length,
    seats: Object.fromEntries(s.players.map((q) => [q, { vp: q === me || over ? vp(s, q) : vp(s, q, false), cards: total(s.ps[q].res), dev: s.ps[q].dev.length + s.ps[q].newDev.length, knights: s.ps[q].knights, road: longestRoad(s, q), longest: s.longest === q, army: s.army === q }])),
    log: s.log.slice(-10),
  };
}
module.exports = {
  name: 'Catan', minPlayers: 2, maxPlayers: 4, create, move, view, waitingOn, currentPlayer,
  summary: (s) => (s.status === 'finished' ? `${s.winners[0]} won.` : `${cur(s)}'s turn.`),
  turnMessage: () => 'Your turn in Catan.',
  finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((q) => [q, vp(s, q)])), lowWins: false }),
  RES, COST, PIPS, V, E, HV, distanceOk, roadOk, canPay,
};
