'use strict';
// Claude for the race solitaires built on the patience engine. It plays from what you can see: face-down
// cards and the stock stay unknown to it. It rebuilds the visible position and searches ahead for the
// sequence of moves that gets the most cards home (and turns face-down cards up), then plays it out.
// When no sequence helps it turns the stock, redeals if allowed, and finally stops.
//   Easy: barely looks ahead (a few dozen positions) and stops after 80 moves.
//   Medium: looks at up to 800 positions per plan. Hard: up to 6,000. Each plan stops after about a fifth of a
//   second (more when it's stuck) so the server stays quick.
const P = require('../games/race/patience');
const { V, fits, foundFor } = P._internals;
const top = (a) => a[a.length - 1];
const LIMIT = { easy: 30, medium: 800, hard: 6000 };
const plans = new Map();

function rebuild(b) {
  const unknown = (c) => ({ id: c.id, r: 0, s: '?', up: false });
  return {
    tableau: b.tableau.map((col) => col.map((c) => (c.up === false ? unknown(c) : { ...c }))),
    cells: b.cells.map((c) => (c ? { ...c } : null)),
    found: b.foundations.map((c, i) => (c ? [...Array(b.foundCounts[i] - 1).fill({ r: 0, s: '?' }), { ...c }] : [])),
    stock: [], waste: b.waste.length ? [{ ...top(b.waste) }] : [], reserve: b.reserve ? [...Array(b.reserveCount - 1).fill({ r: 0, s: '?', up: false }), { ...b.reserve }] : [],
    runs: b.runs, redealsLeft: 0, redealSeed: 0, passes: 0, stuckPasses: 0, last: null, total: b.total,
  };
}
const hash = (x) => x.tableau.map((c) => c.map((k) => k.id).join(',')).join('|') + '#' + x.cells.map((c) => (c ? c.id : '')).join(',') + '#' + x.found.map((f) => f.length).join(',') + '#' + x.waste.length + ',' + x.reserve.length + ',' + x.runs;
// A cheap copy: the engine only changes columns, cells, piles and the top cards it turns over.
const lastCopy = (a) => { const n = a.slice(); if (n.length) n[n.length - 1] = { ...n[n.length - 1] }; if (n.length > 1) n[n.length - 2] = { ...n[n.length - 2] }; return n; };
const copy = (x) => ({ ...x, tableau: x.tableau.map(lastCopy), cells: x.cells.slice(), found: x.found.map((f) => f.slice()), waste: x.waste.slice(), reserve: lastCopy(x.reserve), stock: x.stock.slice() });
function homeOf(x, rule) { return rule.found === 'runs' ? x.runs * 13 : x.found.reduce((a, f) => a + f.length, 0); }
function evaluate(x, rule) {
  let h = homeOf(x, rule) * 20;
  for (const col of x.tableau) { if (!col.length) h += 6; for (let i = 0; i < col.length; i++) if (col[i].s === '?') h -= 6; }
  h += x.cells.filter((c) => !c).length * 2;
  // Cards buried under higher cards have to be dug out: count those, low cards counting most.
  if (rule.found !== 'runs') for (const col of x.tableau) for (let i = 0; i < col.length - 1; i++) {
    const c = col[i]; if (c.s === '?') continue; let over = 0;
    for (let j = i + 1; j < col.length; j++) if (col[j].s !== '?' && col[j].r > c.r) over++;
    if (over) h -= over * (0.4 + (14 - c.r) / 13);
  }
  if (rule.found === 'runs') for (const col of x.tableau) for (let i = 1; i < col.length; i++) if (col[i].up && col[i - 1].up && col[i - 1].s === col[i].s && col[i - 1].r === col[i].r + 1) h += 1.5;
  return h;
}
function candidates(x, rule) {
  // Only moves that can be legal, so the search doesn't waste time on errors.
  const out = [];
  const srcs = [];
  x.tableau.forEach((col, i) => { for (let k = 1; k <= col.length; k++) { const c = col[col.length - k]; if (!c.up || c.s === '?') break; srcs.push({ from: `t${i}`, n: k, c, whole: k === col.length }); if (rule.groups === 'one') break; } });
  x.cells.forEach((c, i) => { if (c) srcs.push({ from: `c${i}`, n: 1, c }); });
  if (x.waste.length) srcs.push({ from: 'w', n: 1, c: top(x.waste) }); if (x.reserve.length && x.reserve[x.reserve.length - 1].s !== '?') srcs.push({ from: 'r', n: 1, c: top(x.reserve) });
  const freeCell = x.cells.indexOf(null);
  for (const s of srcs) {
    if (s.n === 1 && rule.found !== 'runs' && foundFor(x, rule, s.c) >= 0) out.push({ type: 'move', from: s.from, n: 1, to: 'f' });
    let triedEmpty = false;
    x.tableau.forEach((col, j) => {
      if (`t${j}` === s.from) return;
      if (col.length) { if (top(col).s !== '?' && fits(rule, top(col), s.c)) out.push({ type: 'move', from: s.from, n: s.n, to: `t${j}` }); return; }
      if (triedEmpty || s.whole || rule.empty === 'none' || rule.empty === 'reserve' || (rule.empty === 'king' && s.c.r !== 13)) return;
      triedEmpty = true; out.push({ type: 'move', from: s.from, n: s.n, to: `t${j}` });
    });
    if (s.n === 1 && s.from[0] !== 'c' && freeCell >= 0) out.push({ type: 'move', from: s.from, n: 1, to: `c${freeCell}` });
  }
  return out;
}
function plan(b, type, level, mult = 1) {
  const rule = V[type]; const eng = P[type].race;
  const start = rebuild(b); const startH = evaluate(start, rule); const startHome = homeOf(start, rule);
  const seen = new Set([hash(start)]); const frontier = [{ x: start, path: [], h: startH }];
  let best = { h: startH, path: [] }; let nodes = 0; const t0 = Date.now();
  while (frontier.length && nodes < LIMIT[level] * mult && Date.now() - t0 < ({ easy: 100, medium: 200, hard: 450 }[level]) * mult) {
    frontier.sort((a, b2) => b2.h - a.h); const cur = frontier.shift(); nodes++;
    for (const a of candidates(cur.x, rule)) {
      const nx = copy(cur.x);
      try { eng.move(nx, a); } catch (e) { continue; }
      const k = hash(nx); if (seen.has(k)) continue; seen.add(k);
      const revealed = nx.tableau.some((col) => col.length && top(col).s === '?');
      const h = evaluate(nx, rule) + (revealed ? 25 : 0) - (cur.path.length + 1) * 0.05;
      const node = { x: nx, path: [...cur.path, a], h };
      if (h > best.h + 0.5) best = node;
      if (homeOf(nx, rule) === nx.total) return node.path;
      if (revealed) continue; // can't see past a new card: stop this line here
      frontier.push(node);
    }
    if (frontier.length > 4000) frontier.splice(3000);
  }
  return best.path;
}
function choose(v, me, level) {
  const b = v.mine; if (!b) return [{ type: 'finish' }];
  const type = b.variant; const eng = P[type].race; const qk = `${me}:${type}`;
  if ((level === 'easy' && v.myMoves >= 80) || v.myMoves >= 900) return [{ type: 'finish' }];
  let q = plans.get(qk);
  if (q && q.at === v.myMoves && q.steps.length) {
    const x = rebuild(b); try { eng.move(x, q.steps[0]); } catch (e) { q = null; }
  } else q = null;
  if (!q) { let steps = plan(b, type, level); if (!steps.length && level !== 'easy') steps = plan(b, type, level, 2); q = { steps, at: v.myMoves }; if (plans.size > 500) plans.clear(); }
  const out = [];
  if (q.steps.length) { const step = q.steps.shift(); out.push(step); plans.set(qk, { steps: q.steps, at: v.myMoves + 1 }); }
  else plans.delete(qk);
  if (b.hasStock && (b.stock || (b.stockKind === 'waste' && b.waste.length && b.passesLeft > 0 && b.stuckPasses < 2))) out.push({ type: 'draw' });
  if (b.canRedeal && b.redealsLeft) out.push({ type: 'redeal' });
  out.push({ type: 'finish' });
  return out;
}
module.exports = Object.fromEntries(Object.keys(V).map((k) => [k, { choose }]));
