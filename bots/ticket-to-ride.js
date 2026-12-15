'use strict';
// Claude for Ticket to Ride. It plans the cheapest network linking its tickets (routes it owns cost
// nothing, routes others hold are closed), collects the colors that plan needs, and claims the longest
// planned route it can pay for. With its tickets done and trains to spare, it draws more tickets (hard and
// medium) or grabs long routes for points.
//   Hard: picks tickets that share track and plans around blocked routes. Medium: keeps the two shortest
//   tickets and draws from the deck more. Easy: keeps tickets at random and claims whatever it can afford.
const { CITY } = require('../games/ticket-to-ride');
function paths(v, me) {
  const adj = {}; for (const r of v.routes) { if (r.owner && r.owner !== me) continue; if (!r.owner && r.blocked) continue; (adj[r.a] = adj[r.a] || []).push(r); (adj[r.b] = adj[r.b] || []).push(r); }
  return (a, b) => {
    const dist = { [a]: 0 }; const prev = {}; const q = new Set(Object.keys(CITY));
    while (q.size) { let u = null; for (const x of q) if (dist[x] !== undefined && (u === null || dist[x] < dist[u])) u = x; if (u === null) break; q.delete(u); if (u === b) break;
      for (const r of adj[u] || []) { const w = r.owner === me ? 0 : r.len; const o = r.a === u ? r.b : r.a; if (dist[o] === undefined || dist[u] + w < dist[o]) { dist[o] = dist[u] + w; prev[o] = r; } } }
    if (dist[b] === undefined) return null; const route = []; let x = b; while (x !== a) { const r = prev[x]; route.push(r); x = r.a === x ? r.b : r.a; } return { cost: dist[b], route };
  };
}
const count = (cards) => { const c = {}; for (const x of cards) c[x] = (c[x] || 0) + 1; return c; };
function affordable(v, r) {
  const c = count(v.cards); const loco = c.loco || 0; const me = v.seats; void me;
  const colors = r.color === 'gray' ? Object.keys(c).filter((k) => k !== 'loco') : [r.color];
  let best = null; for (const col of colors.length ? colors : ['red']) { const have = c[col] || 0; if (have + loco >= r.len) { if (!best || have > (c[best] || 0)) best = col; } }
  if (!best && r.color === 'gray' && loco >= r.len) best = Object.keys(c).find((k) => k !== 'loco') || 'red';
  return best;
}
function choose(v, me, level) {
  if (!v.turn || (v.phase !== 'setup' && v.turn !== me)) return [];
  if (v.phase === 'setup' || v.phase === 'tickets') {
    if (!v.offer.length) return [];
    const min = v.phase === 'setup' ? 2 : 1; const sp = paths(v, me);
    if (level === 'easy') return [{ type: 'keep', ids: v.offer.slice(0, min + (Math.random() < 0.4 ? 1 : 0)).map((t) => t.id) }];
    const scored = v.offer.map((t) => { const p = sp(t.a, t.b); return { t, cost: p ? p.cost : 99, val: p ? t.pts / Math.max(1, p.cost) : -1 }; }).sort((a, b) => (level === 'hard' ? b.val - a.val : a.cost - b.cost));
    const trainsLeft = v.seats[me].trains; const keep = scored.slice(0, min);
    if (level === 'hard') for (const x of scored.slice(min)) if (x.val >= 0.9 && x.cost < trainsLeft - keep.reduce((n, k) => n + k.cost, 0) - 6) keep.push(x);
    return [{ type: 'keep', ids: keep.map((x) => x.t.id) }];
  }
  const sp = paths(v, me); const open = v.tickets.filter((t) => !t.done);
  const plan = new Map(); for (const t of open) { const p = sp(t.a, t.b); if (p && p.cost <= v.seats[me].trains) for (const r of p.route) if (!r.owner) plan.set(r.id, r); }
  const need = count([...plan.values()].flatMap((r) => (r.color === 'gray' ? [] : Array(r.len).fill(r.color))));
  const drawPick = (second) => {
    const idx = v.market.findIndex((c) => c !== 'loco' && need[c]); if (idx >= 0) return { type: 'draw', from: idx };
    if (!second && level === 'hard' && v.market.includes('loco') && plan.size) return { type: 'draw', from: v.market.indexOf('loco') };
    return v.deck ? { type: 'draw', from: 'deck' } : { type: 'draw', from: v.market.findIndex((c) => c !== 'loco') };
  };
  if (v.phase === 'draw2') return [drawPick(true), { type: 'draw', from: 'deck' }, ...v.market.map((c, i) => ({ type: 'draw', from: i }))];
  const claimable = (list) => list.filter((r) => r.len <= v.seats[me].trains && affordable(v, r)).sort((a, b) => b.len - a.len);
  if (level === 'easy') { const any = claimable(v.routes.filter((r) => !r.owner && !r.blocked)); if (any.length && Math.random() < 0.5) return [{ type: 'claim', route: any[0].id, color: affordable(v, any[0]) }, drawPick(false)]; }
  const mine = claimable([...plan.values()]);
  if (mine.length) return [{ type: 'claim', route: mine[0].id, color: affordable(v, mine[0]) }, drawPick(false)];
  if (!plan.size) {
    if (level !== 'easy' && v.seats[me].trains > 14 && v.ticketsLeft) return [{ type: 'tickets' }, drawPick(false)];
    const pts = claimable(v.routes.filter((r) => !r.owner && !r.blocked)); if (pts.length && (pts[0].len >= 3 || v.seats[me].trains <= 6)) return [{ type: 'claim', route: pts[0].id, color: affordable(v, pts[0]) }, drawPick(false)];
  }
  // Running low on trains or the game's ending: spend cards on whatever scores.
  if (v.lastRound) { const any = claimable(v.routes.filter((r) => !r.owner && !r.blocked)); if (any.length) return [{ type: 'claim', route: any[0].id, color: affordable(v, any[0]) }, drawPick(false)]; }
  return [drawPick(false), { type: 'draw', from: 'deck' }];
}
module.exports = { 'ticket-to-ride': { choose } };
