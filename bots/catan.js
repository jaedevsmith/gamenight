'use strict';
// Claude for Catan.
//   Hard: settles on high-probability corners with a good resource mix (and ports), builds cities first,
//     aims roads at the best open spot, trades with the bank toward its next build, plays knights to
//     chase the robber off and win Largest Army, and points the robber at the leader.
//   Medium: the same plan with rougher spot choices and fewer card tricks.
//   Easy: settles loosely, builds what it happens to afford, and rarely trades.
const { RES, COST, PIPS, distanceOk, roadOk, canPay } = require('../games/catan');
function spotValue(v, i, me) {
  const seen = new Set(); let val = 0;
  for (const h of v.V[i].hexes) { const hx = v.hexes[h]; if (hx.res === 'desert') continue; val += PIPS[hx.num] || 0; if (!seen.has(hx.res)) { seen.add(hx.res); val += 1.2; } }
  if (v.ports.some((p) => v.E[p.edge].a === i || v.E[p.edge].b === i)) val += 1;
  return val;
}
const st = (v) => ({ bld: v.bld, roads: v.roads });
function bestOpen(v, me, filter) { let best = -1; let bv = -Infinity; v.V.forEach((_, i) => { if (!distanceOk(st(v), i) || (filter && !filter(i))) return; const x = spotValue(v, i, me); if (x > bv) { bv = x; best = i; } }); return best; }
function roadToward(v, me, target) {
  // Breadth-first from my network to the target corner; return the first edge on the way.
  const start = new Set(); v.V.forEach((x, i) => { if ((v.bld[i] && v.bld[i].p === me) || x.edges.some((e) => v.roads[e] === me)) start.add(i); });
  const prev = new Map(); const q = [...start]; const seen = new Set(start);
  while (q.length) { const u = q.shift(); if (u === target) break; if (v.bld[u] && v.bld[u].p !== me) continue; for (const e of v.V[u].edges) { if (v.roads[e] !== undefined && v.roads[e] !== me) continue; const o = v.E[e].a === u ? v.E[e].b : v.E[e].a; if (seen.has(o)) continue; seen.add(o); prev.set(o, { u, e }); q.push(o); } }
  if (!prev.has(target) && !start.has(target)) return null;
  let x = target; let first = null; while (prev.has(x)) { const { u, e } = prev.get(x); if (v.roads[e] === undefined) first = e; x = u; }
  return first;
}
function choose(v, me, level) {
  if (!v.turn || (v.phase !== 'discard' && v.turn !== me)) return [];
  if (v.phase === 'setup-settlement') { if (level === 'easy') { const ok = v.V.map((_, i) => i).filter((i) => distanceOk(st(v), i)).sort((a, b) => spotValue(v, b, me) - spotValue(v, a, me)).slice(0, 12); return [{ type: 'settle', v: ok[Math.floor(Math.random() * ok.length)] }]; } return [{ type: 'settle', v: bestOpen(v, me) }]; }
  if (v.phase === 'setup-road') { const s0 = v.lastSettle; const target = bestOpen(v, me, (i) => i !== s0); const e = v.V[s0].edges.filter((x) => v.roads[x] === undefined).sort((a, b) => { const o = (x) => (v.E[x].a === s0 ? v.E[x].b : v.E[x].a); const d = (x) => Math.hypot(v.V[o(x)].x - v.V[target].x, v.V[o(x)].y - v.V[target].y); return d(a) - d(b); })[0]; return [{ type: 'road', e }]; }
  if (v.phase === 'discard') { const need = v.discardNeed; const res = { ...v.res }; const give = {}; for (let k = 0; k < need; k++) { const r = RES.slice().sort((a, b) => res[b] - res[a])[0]; res[r]--; give[r] = (give[r] || 0) + 1; } return [{ type: 'discard', cards: give }]; }
  if (v.phase === 'robber') {
    const leader = v.players.filter((p) => p !== me).sort((a, b) => v.seats[b].vp - v.seats[a].vp)[0];
    let best = 0; let bv = -Infinity;
    v.hexes.forEach((h, i) => { if (i === v.robber || h.res === 'desert') return; let val = 0; let mine = false; for (const c of h.corners) { const b = v.bld[c]; if (!b) continue; if (b.p === me) mine = true; else val += (b.city ? 2 : 1) * (PIPS[h.num] || 0) * (b.p === leader && level !== 'easy' ? 1.6 : 1); } if (mine) val -= 20; if (level === 'easy') val += Math.random() * 8; if (val > bv) { bv = val; best = i; } });
    const victims = [...new Set(v.hexes[best].corners.map((c) => v.bld[c] && v.bld[c].p).filter((q) => q && q !== me))].sort((a, b) => v.seats[b].vp - v.seats[a].vp);
    return [{ type: 'robber', hex: best, from: victims[0] }];
  }
  const myHex = (h) => v.hexes[h].corners.some((c) => v.bld[c] && v.bld[c].p === me);
  if (v.phase === 'roll') {
    if (!v.played && v.dev.includes('knight') && level !== 'easy' && (myHex(v.robber) || (level === 'hard' && v.seats[me].knights >= 2))) return [{ type: 'play', card: 'knight' }, { type: 'roll' }];
    return [{ type: 'roll' }];
  }
  if (v.phase !== 'main') return [{ type: 'end' }];
  const res = v.res;
  if (v.free) { const t = bestOpen(v, me); let e = t >= 0 ? roadToward(v, me, t) : null; if (e === null || e === undefined) e = v.E.map((_, i) => i).find((i) => roadOk(st(v), me, i)); if (e !== undefined && e !== null) return [{ type: 'road', e }, { type: 'end' }]; }
  // Development cards worth playing now.
  if (!v.played && level === 'hard') {
    if (v.dev.includes('monopoly')) { const r = RES.slice().sort((a, b) => (res[a] - res[b]))[0]; if (Object.values(v.seats).reduce((n, x) => n + x.cards, 0) - Object.values(res).reduce((a, b) => a + b, 0) >= 8) return [{ type: 'play', card: 'monopoly', r1: r }, { type: 'end' }]; }
    if (v.dev.includes('plenty')) { const want = ['wheat', 'ore', 'wood', 'brick', 'sheep'].filter((r) => res[r] < (COST.city[r] || 1)); return [{ type: 'play', card: 'plenty', r1: want[0] || 'ore', r2: want[1] || want[0] || 'wheat' }, { type: 'end' }]; }
    if (v.dev.includes('roads')) return [{ type: 'play', card: 'roads' }, { type: 'end' }];
  }
  const mySettle = Object.keys(v.bld).filter((k) => v.bld[k].p === me && !v.bld[k].city).map(Number).sort((a, b) => spotValue(v, b, me) - spotValue(v, a, me));
  if (mySettle.length && canPay({ res }, COST.city)) return [{ type: 'city', v: mySettle[0] }, { type: 'end' }];
  const reach = bestOpen(v, me, (i) => v.V[i].edges.some((e) => v.roads[e] === me));
  if (reach >= 0 && canPay({ res }, COST.settlement)) return [{ type: 'settle', v: reach }, { type: 'end' }];
  const target = bestOpen(v, me); const nRoads = Object.values(v.roads).filter((x) => x === me).length;
  if (canPay({ res }, COST.road) && reach < 0 && target >= 0 && nRoads < 15) { const e = roadToward(v, me, target); if (e !== null && e !== undefined) return [{ type: 'road', e }, { type: 'end' }]; }
  if (canPay({ res }, COST.dev) && v.devLeft && (level !== 'easy' || Math.random() < 0.5) && !(mySettle.length && res.ore < 4 && level === 'hard' && res.wheat >= 1 && res.ore >= 2)) return [{ type: 'buy-dev' }, { type: 'end' }];
  // Bank trades toward the next build.
  if (level !== 'easy') {
    const goal = mySettle.length && res.ore + res.wheat >= 3 ? COST.city : reach >= 0 ? COST.settlement : COST.road;
    const short = RES.find((r) => (goal[r] || 0) > res[r]);
    const spare = RES.filter((r) => res[r] - (goal[r] || 0) >= v.rates[r]).sort((a, b) => res[b] - res[a])[0];
    if (short && spare) return [{ type: 'trade', give: spare, get: short }, { type: 'end' }];
  }
  return [{ type: 'end' }];
}
module.exports = { catan: { choose } };
